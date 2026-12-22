import { useState } from 'react';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { Settings as SettingsIcon, Image as ImageIcon, Save, CreditCard, Users, Plus, Lock } from 'lucide-react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { usePlan } from '../hooks/usePlan';
import UserAvatar from '../components/UserAvatar';
import { Camera, Trash2 } from 'lucide-react';

const SettingsPage = () => {
  const { company, login, user } = useAuth();
  const navigate = useNavigate();
  const [logoUrl, setLogoUrl] = useState(company?.logoUrl || '');
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarMessage, setAvatarMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [passwordOk, setPasswordOk] = useState(false);
  const isCompanyAdmin = user?.role === 'COMPANY_ADMIN';
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isPasswordSaving, setIsPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState('');

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      // Créer un aperçu
      setLogoUrl(URL.createObjectURL(file));
    }
  };

  const handleSaveLogo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !company) return;

    setIsSaving(true);
    setMessage('');
    
    const formData = new FormData();
    formData.append('logo', selectedFile);

    try {
      const res = await api.put(`/companies/${company.id}/logo`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      // Mettre à jour le contexte avec le nouveau logo
      if (user) {
        login(user, res.data.company);
      }
      setMessage('Logo mis à jour avec succès !');
    } catch (error: any) {
      console.error('Error updating logo', error);
      const msg = error.response?.data?.message || 'Erreur lors de la mise à jour du logo.';
      setMessage(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const saveAvatar = async (file: File | null) => {
    if (!user) return;
    if (file && file.size > 3 * 1024 * 1024) {
      setAvatarMessage({ ok: false, text: 'Image trop lourde (3 Mo maximum).' });
      return;
    }
    setAvatarBusy(true);
    setAvatarMessage(null);
    try {
      let avatarUrl: string | null = null;
      if (file) {
        const data = new FormData();
        data.append('avatar', file);
        const res = await api.put('/auth/avatar', data, { headers: { 'Content-Type': 'multipart/form-data' } });
        avatarUrl = res.data.avatarUrl;
      } else {
        await api.delete('/auth/avatar');
      }
      login({ ...user, avatarUrl }, company);
      setAvatarMessage({ ok: true, text: file ? 'Photo mise à jour.' : 'Photo retirée.' });
    } catch (error: any) {
      setAvatarMessage({ ok: false, text: error.response?.data?.message || "L'envoi de la photo a échoué." });
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (newPassword !== confirmPassword) {
      setPasswordOk(false);
      setPasswordMessage("Les mots de passe ne correspondent pas.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordOk(false);
      setPasswordMessage("Le mot de passe doit contenir au moins 8 caractères.");
      return;
    }

    setIsPasswordSaving(true);
    setPasswordMessage('');

    try {
      // Route ouverte à tout compte connecté (l'ancienne était réservée aux administrateurs).
      const res = await api.post('/auth/change-password', { currentPassword, newPassword });
      setPasswordOk(true);
      setPasswordMessage(res.data?.message ?? 'Mot de passe modifié.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error: any) {
      console.error('Error updating password', error);
      const msg = error.response?.data?.message || 'Erreur lors de la mise à jour du mot de passe.';
      setPasswordOk(false);
      setPasswordMessage(msg);
    } finally {
      setIsPasswordSaving(false);
    }
  };

  const handleAddEmployee = () => {
    if (!company) return;
    
    navigate('/payment', {
      state: {
        plan: {
          id: company.plan,
          name: company.plan,
          finalPrice: 850
        },
        extraEmployees: 1, // On ajoute 1
        isAddOn: true,
        companyName: company.name,
        companyId: company.id
      }
    });
  };

  const { maxEmployees: getMaxEmployees } = usePlan();
  const maxEmployees = getMaxEmployees();

  return (
    <div className="space-y-8 max-w-4xl mx-auto pb-12">
      <div>
        <h1 className="text-3xl font-extrabold text-gray-900 dark:text-white flex items-center gap-3">
          <SettingsIcon className="w-8 h-8 text-orange-500" /> {isCompanyAdmin ? "Paramètres de l'entreprise" : 'Mon compte'}
        </h1>
        <p className="text-gray-500 dark:text-gray-400 mt-1">{isCompanyAdmin ? "Personnalisez l'expérience Bamousso pour vos collaborateurs." : 'Gérez la sécurité de votre compte.'}</p>
      </div>

      {isCompanyAdmin && <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Section Logo */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white dark:bg-gray-800 p-8 rounded-3xl shadow-xl border border-gray-100 dark:border-gray-700"
        >
          <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-gray-400" /> Identité Visuelle
          </h2>
          
          <form onSubmit={handleSaveLogo} className="space-y-6">
            <div className="flex flex-col gap-6 items-center text-center">
              <div className="w-40 h-40 rounded-3xl border-2 border-dashed border-gray-300 dark:border-gray-600 flex items-center justify-center bg-gray-50 dark:bg-gray-900 shrink-0 overflow-hidden relative group shadow-inner">
                {logoUrl ? (
                  <img src={logoUrl} alt="Aperçu du logo" className="w-full h-full object-contain p-4 transition-transform group-hover:scale-110" />
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <ImageIcon className="w-10 h-10 text-gray-300" />
                    <span className="text-xs text-gray-400 font-bold px-4">Aucun logo</span>
                  </div>
                )}
                <label className="absolute inset-0 bg-brand-primary/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-xs font-black uppercase tracking-widest backdrop-blur-sm">
                  Modifier
                  <input type="file" className="hidden" accept="image/*" onChange={handleFileChange} />
                </label>
              </div>
              
              <div className="w-full space-y-4">
                {message && (
                  <div className={`p-3 rounded-xl text-xs font-bold uppercase tracking-wider ${message.includes('Erreur') ? 'bg-red-500/10 text-red-500' : 'bg-green-500/10 text-green-500'}`}>
                    {message}
                  </div>
                )}

                <button 
                  type="submit" 
                  disabled={isSaving || !selectedFile}
                  className="w-full flex items-center justify-center gap-2 bg-linear-to-r from-orange-500 to-orange-600 text-white px-6 py-3.5 rounded-2xl font-black shadow-lg shadow-orange-500/20 hover:shadow-orange-500/40 transition-all disabled:opacity-30 disabled:grayscale"
                >
                  {isSaving ? 'Enregistrement...' : <><Save className="w-5 h-5" /> Enregistrer</>}
                </button>
              </div>
            </div>
          </form>
        </motion.div>

        {/* Section Abonnement */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white dark:bg-gray-800 p-8 rounded-3xl shadow-xl border border-gray-100 dark:border-gray-700 flex flex-col"
        >
          <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-gray-400" /> Abonnement & Offre
          </h2>

          <div className="flex-1 space-y-6">
            <div className="p-4 bg-gray-50 dark:bg-gray-900/50 rounded-2xl border border-gray-100 dark:border-gray-700">
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs font-bold text-gray-500 uppercase tracking-widest">Formule actuelle</span>
                <span className="px-2 py-0.5 bg-brand-primary/10 text-brand-primary text-[10px] font-black rounded-md">{company?.subscriptionStatus}</span>
              </div>
              <p className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-tighter">{company?.plan}</p>
            </div>

            <div className="p-4 bg-orange-500/5 rounded-2xl border border-orange-500/10">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-orange-500/20 flex items-center justify-center">
                  <Users className="w-6 h-6 text-orange-500" />
                </div>
                <div>
                  <p className="text-sm font-bold text-gray-900 dark:text-white">Capacité d'employés</p>
                  <p className="text-xs text-gray-500">
                    <span className="font-black text-orange-500">{maxEmployees === null || maxEmployees === Infinity ? 'Illimité' : maxEmployees}</span> collaborateurs autorisés
                  </p>
                </div>
              </div>
              
              {company?.plan !== 'KORO' && (
                <div className="mt-4 pt-4 border-t border-orange-500/10">
                  <p className="text-[10px] text-gray-400 font-bold uppercase mb-3">Besoin de plus de place ?</p>
                  <button 
                    onClick={handleAddEmployee}
                    className="w-full flex items-center justify-center gap-2 p-3 bg-orange-500 text-white rounded-xl text-xs font-black shadow-lg shadow-orange-500/20 hover:bg-orange-600 transition-colors"
                  >
                    <Plus className="w-4 h-4" /> Ajouter 1 employé
                  </button>
                </div>
              )}
            </div>
            
            <p className="text-[10px] text-gray-400 text-center leading-tight">
              Pour changer de formule ou résilier, veuillez contacter le support client Bamousso.
            </p>
          </div>
        </motion.div>
      </div>}

      {/* Photo de profil : pour tout le monde */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
        className="bg-white dark:bg-gray-800 p-8 rounded-3xl shadow-xl border border-gray-100 dark:border-gray-700 max-w-2xl"
      >
        <h2 className="text-xl font-bold mb-6 flex items-center gap-2 text-gray-900 dark:text-white">
          <Camera className="w-5 h-5 text-gray-400" /> Photo de profil
        </h2>
        <div className="flex flex-wrap items-center gap-6">
          <UserAvatar firstName={user?.firstName} lastName={user?.lastName} avatarUrl={user?.avatarUrl} size={88} />
          <div className="space-y-3">
            <div className="flex flex-wrap gap-3">
              <label className={`inline-flex items-center gap-2 px-5 py-3 rounded-2xl font-bold bg-brand-primary text-white cursor-pointer hover:opacity-90 ${avatarBusy ? 'opacity-50 pointer-events-none' : ''}`}>
                <Camera className="w-4 h-4" /> {avatarBusy ? 'Envoi…' : user?.avatarUrl ? 'Changer la photo' : 'Ajouter une photo'}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={avatarBusy}
                  onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ''; if (f) void saveAvatar(f); }} />
              </label>
              {user?.avatarUrl && (
                <button type="button" disabled={avatarBusy} onClick={() => void saveAvatar(null)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl font-bold border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50">
                  <Trash2 className="w-4 h-4" /> Retirer
                </button>
              )}
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">JPEG, PNG ou WebP, 3 Mo maximum.</p>
            {avatarMessage && (
              <p role={avatarMessage.ok ? 'status' : 'alert'} className={`text-sm font-bold ${avatarMessage.ok ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}`}>{avatarMessage.text}</p>
            )}
          </div>
        </div>
      </motion.div>

      {/* Section Sécurité */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="bg-white dark:bg-gray-800 p-8 rounded-3xl shadow-xl border border-gray-100 dark:border-gray-700 max-w-2xl"
      >
        <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
          <Lock className="w-5 h-5 text-gray-400" /> Sécurité & Mot de passe
        </h2>
        
        <form onSubmit={handleUpdatePassword} className="space-y-6">
          <div className="space-y-4">
            <div>
              <label htmlFor="current-password" className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Mot de passe actuel</label>
              <input
                id="current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full p-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-brand-primary text-gray-900 dark:text-white"
                placeholder="Par exemple celui reçu de votre employeur"
              />
            </div>
            <div>
              <label htmlFor="new-password" className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Nouveau mot de passe</label>
              <input 
                id="new-password"
                autoComplete="new-password"
                type="password" 
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full p-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-brand-primary text-gray-900 dark:text-white"
                placeholder="Minimum 8 caractères"
              />
            </div>
            <div>
              <label htmlFor="confirm-password" className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-1">Confirmer le nouveau mot de passe</label>
              <input 
                id="confirm-password"
                autoComplete="new-password"
                type="password" 
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full p-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-brand-primary text-gray-900 dark:text-white"
                placeholder="Répétez le mot de passe"
              />
            </div>

            {passwordMessage && (
              <div role={passwordOk ? 'status' : 'alert'} className={`p-3 rounded-xl text-sm font-bold ${passwordOk ? 'bg-green-500/10 text-green-700 dark:text-green-400' : 'bg-red-500/10 text-red-700 dark:text-red-400'}`}>
                {passwordMessage}
              </div>
            )}

            <button 
              type="submit" 
              disabled={isPasswordSaving || !currentPassword || !newPassword || !confirmPassword}
              className="w-full flex items-center justify-center gap-2 bg-gray-900 dark:bg-gray-700 text-white px-6 py-3.5 rounded-2xl font-black shadow-lg hover:bg-gray-800 dark:hover:bg-gray-600 transition-all disabled:opacity-30"
            >
              {isPasswordSaving ? 'Mise à jour...' : <><Save className="w-5 h-5" /> Mettre à jour le mot de passe</>}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

export default SettingsPage;

