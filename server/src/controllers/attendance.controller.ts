import { Request, Response } from "express";
import prisma from "../utils/prisma.js";
import { notifyAdmins } from "../utils/notifications.js";
import { markMissingAbsences } from "../utils/autoAbsence.js";
import { logger } from "../utils/logger.js";

// L'employé pointe son arrivée ou son départ
export const toggleClock = async (req: Request, res: Response): Promise<any> => {
  try {
    const userId = (req as any).user.id;
    const { latitude: lat, longitude: lon } = req.body;

    const parseCoord = (coord: any): number | null => {
      if (coord === null || coord === undefined || coord === "") return null;
      const num = parseFloat(coord);
      return isNaN(num) ? null : num;
    };

    const latitude = parseCoord(lat);
    const longitude = parseCoord(lon);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Cherche s'il y a déjà un pointage pour aujourd'hui
    let attendance = await prisma.attendance.findFirst({
      where: {
        employeeId: userId,
        date: {
          gte: today,
        }
      }
    });

    // Une absence posée automatiquement ne bloque pas un pointage tardif :
    // la journée redevient une arrivée normale.
    const autoAbsence = attendance && attendance.status === "ABSENT" && !attendance.checkIn ? attendance : null;

    if (!attendance || autoAbsence) {
      // Pointage d'arrivée (Check In)
      const arrival = {
        checkIn: new Date(),
        status: autoAbsence ? "LATE" : "PRESENT",
        latitude,
        longitude
      };
      attendance = autoAbsence
        ? await prisma.attendance.update({ where: { id: autoAbsence.id }, data: arrival })
        : await prisma.attendance.create({ data: { employeeId: userId, date: new Date(), ...arrival } });

      if (latitude !== null && longitude !== null) {
        await prisma.user.update({
          where: { id: userId },
          data: { currentLat: latitude, currentLng: longitude, lastLocationUpdate: new Date() }
        });
      }

      // Notifier les admins
      const user = (req as any).user;
      const dbUser = await prisma.user.findUnique({ where: { id: userId }, select: { firstName: true, lastName: true, email: true } });
      const userName = dbUser && dbUser.firstName && dbUser.lastName ? `${dbUser.firstName} ${dbUser.lastName}` : (dbUser?.email || "Un employé");
      await notifyAdmins(user.companyId, "Nouveau Pointage", `${userName} vient de pointer son arrivée.`);

      return res.status(201).json({ message: "Arrivée enregistrée avec succès", attendance });
    } else if (!attendance.checkOut) {
      // Pointage de départ (Check Out)
      attendance = await prisma.attendance.update({
        where: { id: attendance.id },
        data: { 
          checkOut: new Date(),
          latitude, // on peut mettre à jour ou garder l'ancien
          longitude
        }
      });

      if (latitude !== null && longitude !== null) {
        await prisma.user.update({
          where: { id: userId },
          data: { currentLat: latitude, currentLng: longitude, lastLocationUpdate: new Date() }
        });
      }

      // Notifier les admins
      const user = (req as any).user;
      const dbUser = await prisma.user.findUnique({ where: { id: userId }, select: { firstName: true, lastName: true, email: true } });
      const userName = dbUser && dbUser.firstName && dbUser.lastName ? `${dbUser.firstName} ${dbUser.lastName}` : (dbUser?.email || "Un employé");
      await notifyAdmins(user.companyId, "Départ Pointage", `${userName} vient de pointer son départ.`);

      return res.json({ message: "Départ enregistré avec succès", attendance });
    } else {
      return res.status(400).json({ message: "Vous avez déjà terminé votre journée." });
    }
  } catch (error: any) {
    res.status(500).json({ message: "Erreur serveur.", error: error.message });
  }
};

export const getAttendances = async (req: Request, res: Response): Promise<any> => {
  try {
    const user = (req as any).user;
    
    // Tous les rôles "employés simples" ne voient que leurs propres pointages
    if (["EMPLOYEE", "LIVREUR", "COMMERCIAL", "VENDEUR", "ASSISTANT", "COMPTABLE"].includes(user.role)) {
      const attendances = await prisma.attendance.findMany({
        where: { employeeId: user.id },
        orderBy: { date: 'desc' }
      });
      return res.json(attendances);
    }

    // Avant d'afficher, on marque absents ceux qui n'ont pas pointé à la fin
    // de leur horaire. Un échec ici ne doit pas empêcher la consultation.
    if (user.companyId) {
      await markMissingAbsences({ companyId: user.companyId }).catch((err) =>
        logger.error("Absences automatiques : échec du marquage", err)
      );
    }

    // HR/Admin voit tout pour leur entreprise
    const attendances = await prisma.attendance.findMany({
      where: {
        employee: { companyId: user.companyId }
      },
      include: { employee: { select: { firstName: true, lastName: true } } },
      orderBy: { date: 'desc' }
    });
    
    res.json(attendances);
  } catch (error: any) {
    res.status(500).json({ message: "Erreur serveur.", error: error.message });
  }
};
