import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, Link } from 'react-router-dom';

import api from '../utils/api';
import { Eye, EyeOff } from 'lucide-react';
import { motion } from 'framer-motion';
import Brand from '../components/Brand';
import ExperienceHeader from '../components/ExperienceHeader';
import { useAuth } from '../context/AuthContext';
import { PRICING_PLANS, planForEmployeeCount } from '@shared/pricing';
import { trackMetaEvent } from '../utils/metaPixel';


const Register = () => {
  const { register, handleSubmit, formState: { errors } } = useForm();
  const navigate = useNavigate();
  const { login } = useAuth();
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [employeeCount, setEmployeeCount] = useState('');
  const plan = PRICING_PLANS[planForEmployeeCount(Number(employeeCount))];
  const [isLoading, setIsLoading] = useState(false);

  const onSubmit = async (data: Record<string, unknown>) => {
    setIsLoading(true);
    setError('');
    try {
      const response = await api.post('/auth/register-company', { ...data, employeeCount: Number(employeeCount) });
      login(response.data.user, response.data.company);
      navigate('/espace-entreprise', { replace: true });
      void trackMetaEvent('CompleteRegistration', { plan: response.data.company.plan, accountType: 'company' });
    } catch (err: any) {
      const message = err.response?.data?.message || 'Une erreur est survenue lors de l\'inscription.';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bm-experience"><ExperienceHeader /><div className="bm-auth-body min-h-screen bg-surface-base py-12 px-4 sm:px-6 lg:px-8 flex items-center justify-center">
      <div className="max-w-4xl w-full space-y-8">
        <div className="text-center">
          <div className="flex justify-center mb-6"><Brand /></div>
          <h2 className="text-3xl font-extrabold text-gray-900 dark:text-white">
            Créez votre espace entreprise
          </h2>
          <p className="mt-2 text-gray-600 dark:text-gray-400">
            Inscription gratuite, sans moyen de paiement. Explorez les outils avant de choisir votre abonnement.
          </p>
        </div>

        <div className="bg-surface-panel rounded-3xl shadow-xl overflow-hidden flex flex-col md:flex-row">
          
          {/* Panneau de gauche : Sélection de l'offre */}
          <div className="md:w-1/3 bg-surface-tonal p-8 border-r border-gray-100 dark:border-gray-700">
            <h3 className="text-lg font-bold mb-4">Votre équipe</h3>
            <label htmlFor="company-employeeCount" className="block text-sm font-semibold mb-2">Combien d’employés avez-vous ?</label>
            <input form="create-company" required id="company-employeeCount" type="number" min="1" max="1000000" step="1"
              inputMode="numeric" placeholder="Ex. 8" value={employeeCount} onChange={e => setEmployeeCount(e.target.value)}
              className="w-full p-3 rounded-xl bg-surface-panel text-text-primary border border-surface-border" />
            {Number(employeeCount) > 0 && <div aria-live="polite" className="mt-5 rounded-xl border border-surface-border bg-surface-panel p-4 space-y-2">
              <p className="text-xs font-bold uppercase text-brand-primary">Formule conseillée</p>
              <p className="text-xl font-bold">{plan.name}</p>
              <p>{plan.employeeRange}</p>
              <strong>{plan.priceMonthly.toLocaleString('fr-FR')} FCFA / mois</strong>
              <p className="text-sm">Aucun débit aujourd’hui. Vous pourrez choisir une autre formule avant de payer.</p>
            </div>}
          </div>

          {/* Panneau de droite : Formulaire */}
          <div className="md:w-2/3 p-8">
            {error && (
              <div className="bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 p-4 rounded-xl mb-6 font-medium text-sm">
                {error}
              </div>
            )}

            <form id="create-company" onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              <div>
                <label htmlFor="company-companyName" className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Nom de l'entreprise</label>
                <input
                  id="company-companyName" {...register('companyName', { required: "Le nom de l'entreprise est requis" })}
                  className="w-full p-3 bg-surface-tonal border border-gray-200 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-gray-900 dark:text-white"
                  placeholder="Ex: TechCorp Inc."
                />
                {errors.companyName && <p className="text-red-500 text-xs mt-1">{errors.companyName.message as string}</p>}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="company-firstName" className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Prénom de l'Admin</label>
                  <input
                    id="company-firstName" {...register('firstName', { required: "Le prénom est requis" })}
                    className="w-full p-3 bg-surface-tonal border border-gray-200 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-gray-900 dark:text-white"
                  />
                  {errors.firstName && <p className="text-red-500 text-xs mt-1">{errors.firstName.message as string}</p>}
                </div>
                <div>
                  <label htmlFor="company-lastName" className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Nom de l'Admin</label>
                  <input
                    id="company-lastName" {...register('lastName', { required: "Le nom est requis" })}
                    className="w-full p-3 bg-surface-tonal border border-gray-200 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-gray-900 dark:text-white"
                  />
                  {errors.lastName && <p className="text-red-500 text-xs mt-1">{errors.lastName.message as string}</p>}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="company-email" className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Email Professionnel</label>
                  <input
                    id="company-email" {...register('email', { required: "L'email est requis", pattern: { value: /\S+@\S+\.\S+/, message: "Email invalide" } })}
                    type="email"
                    className="w-full p-3 bg-surface-tonal border border-gray-200 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-gray-900 dark:text-white"
                    placeholder="admin@entreprise.com"
                  />
                  {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email.message as string}</p>}
                </div>
                <div>
                  <label htmlFor="company-phone" className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Téléphone / WhatsApp</label>
                  <input
                    id="company-phone" {...register('phone', { required: "Le numéro est requis" })}
                    type="tel"
                    className="w-full p-3 bg-surface-tonal border border-gray-200 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-gray-900 dark:text-white"
                    placeholder="+225 00 00 00 00 00"
                  />
                  {errors.phone && <p className="text-red-500 text-xs mt-1">{errors.phone.message as string}</p>}
                </div>
              </div>

              <div>
                <label htmlFor="company-password" className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Mot de passe</label>
                <div className="relative">
                  <input
                    id="company-password" {...register('password', { required: "Le mot de passe est requis", minLength: { value: 8, message: "8 caractères minimum" }, pattern: { value: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, message: "Doit contenir une majuscule, une minuscule et un chiffre" } })}
                    type={showPassword ? "text" : "password"}
                    className="w-full p-3 bg-surface-tonal border border-gray-200 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-gray-900 dark:text-white pr-12"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                {errors.password && <p className="text-red-500 text-xs mt-1">{errors.password.message as string}</p>}
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full bg-orange-500 text-white py-4 rounded-xl font-bold hover:bg-orange-600 transition-colors shadow-lg shadow-orange-500/30 flex justify-center items-center"
              >
                {isLoading ? (
                  <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1 }} className="w-6 h-6 border-2 border-white border-t-transparent rounded-full" />
                ) : (
                  "Créer mon compte gratuitement"
                )}
              </button>
              
              <p className="text-center text-sm text-gray-500 dark:text-gray-400 mt-4">
                Vous avez déjà un compte ? <Link to="/login" className="text-orange-500 font-bold hover:underline">Connectez-vous</Link>
              </p>
            </form>
          </div>
        </div>
      </div>
    </div></div>
  );
};

export default Register;
