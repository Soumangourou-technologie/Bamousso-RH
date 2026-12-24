import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import fs from 'fs';
import { Buffer } from 'node:buffer';
// Interface locale compatible Multer pour éviter les problèmes de types
interface MulterFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
  path?: string;
  filename?: string;
}

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || 'https://dummy.supabase.co';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY || 'dummy_key'; 

if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) {
  console.warn('Supabase URL or Service Key is missing. File uploads might fail.');
}

export const supabase = createClient(supabaseUrl, supabaseServiceKey);

export type UploadResult = { url: string | null; reason?: string };

/**
 * Envoie un fichier dans le stockage Supabase et dit pourquoi en cas d'échec.
 * La raison renvoyée vient de Supabase (« Bucket not found »,
 * « Invalid Compact JWS », « signature verification failed »…) : elle ne
 * contient jamais la clé, et permet de savoir quoi corriger.
 */
export const uploadToStorage = async (file: MulterFile, bucket: string = 'bamousso'): Promise<UploadResult> => {
  let reason: string | undefined;

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) {
    reason = 'stockage non configuré (SUPABASE_URL ou SUPABASE_SERVICE_KEY manquant)';
  } else {
    try {
      let fileBuffer = file.buffer;

      // If using diskStorage, buffer is missing, read from file path
      if (!fileBuffer && file.path) {
        fileBuffer = fs.readFileSync(file.path);
      }

      if (!fileBuffer) {
        reason = 'fichier vide';
      } else {
        const fileExt = (file.originalname.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
        const filePath = `${Date.now()}-${Math.round(Math.random() * 1e9)}.${fileExt}`;

        const { error } = await supabase.storage
          .from(bucket)
          .upload(filePath, fileBuffer, {
            contentType: file.mimetype,
            upsert: false
          });

        if (error) {
          reason = error.message || 'erreur inconnue du stockage';
          console.error('Supabase upload error (Bucket: %s):', bucket, reason);
        } else {
          const { data: { publicUrl } } = supabase.storage
            .from(bucket)
            .getPublicUrl(filePath);
          return { url: publicUrl };
        }
      }
    } catch (error: any) {
      reason = error?.message || 'connexion au stockage impossible';
      console.error('Error uploading to Supabase:', reason);
    }
  }

  // Fallback to local file if it exists (diskStorage)
  if (file.filename) {
    console.log('Using local file fallback:', file.filename);
    return { url: `/uploads/${file.filename}` };
  }

  return { url: null, reason };
};

export const uploadToSupabase = async (file: MulterFile, bucket: string = 'bamousso'): Promise<string | null> =>
  (await uploadToStorage(file, bucket)).url;
