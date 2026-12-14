import { useState, type KeyboardEvent } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { Eye, EyeOff, Lock, Mail, ArrowRight, BriefcaseBusiness, GraduationCap, Users } from 'lucide-react';
import Brand from '../components/Brand';
import ExperienceHeader from '../components/ExperienceHeader';
import { loginDestination } from '../utils/navigation';
import './Login.css';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const Login = () => {
  const { register, handleSubmit, watch, formState: { errors } } = useForm<{ email: string; password: string }>();
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  // « Le fil de connexion » : le fil doré se tisse au fur et à mesure que le formulaire se remplit.
  const email = watch('email') ?? '';
  const password = watch('password') ?? '';
  const emailDone = emailPattern.test(email.trim());
  const progress = loading ? 1 : (emailDone ? 0.45 : Math.min(email.length, 12) / 12 * 0.3) + Math.min(password.length, 8) / 8 * 0.45;
  const ready = emailDone && password.length > 0;

  const onSubmit = async (data: { email: string; password: string }) => {
    setLoading(true);
    setError('');
    try {
      const response = await api.post('/auth/login', data);
      login(response.data.user, response.data.company);
      if (response.data.company?.isLocked) {
        navigate('/locked');
      } else if (location.state?.returnToAcademy === true) {
        const courseId = location.state.courseId;
        const destination = typeof courseId === 'string' ? `/academie?formation=${encodeURIComponent(courseId)}` : '/academie';
        navigate(destination, { replace: true });
      } else {
        const from = location.state?.from ?? new URLSearchParams(location.search).get('from');
        navigate(loginDestination(response.data.user?.role, from), { replace: true });
      }
    } catch (err: any) {
      const message = err.response?.data?.message;
      setError(typeof message === 'string' ? message : 'Connexion impossible. Vérifiez votre réseau et réessayez.');
    } finally {
      setLoading(false);
    }
  };

  const watchCaps = (event: KeyboardEvent<HTMLInputElement>) => setCapsLock(event.getModifierState?.('CapsLock') ?? false);

  return (
    <div className="bm-experience"><ExperienceHeader />
      <main className="bml">
        <section className="bml-visual" aria-hidden="true">
          <img className="bml-photo" src="/bamousso/bamousso-accueil.webp" alt="" width={1248} height={704} />
          <div className="bml-veil" />
          <div className="bml-visual-content">
            <p className="bml-eyebrow"><i />La mère des RH</p>
            <p className="bml-quote">Bon retour <span>parmi nous.</span></p>
            <p className="bml-sub">Chaque connexion reprend le fil là où vous l’avez laissé.</p>
            <ul className="bml-chips">
              <li><BriefcaseBusiness size={15} />Emploi</li>
              <li><GraduationCap size={15} />Formation</li>
              <li><Users size={15} />Gestion RH</li>
            </ul>
          </div>
          <div className="bml-selvage" />
        </section>

        <section className="bml-panel">
          <div className={`bml-card${error ? ' is-error' : ''}${ready ? ' is-ready' : ''}`}>
            <svg className="bml-thread" viewBox="0 0 24 400" preserveAspectRatio="none" aria-hidden="true">
              <path className="bml-thread-track" d="M12 0 C 22 50, 2 100, 12 150 S 22 250, 12 300 S 2 370, 12 400" pathLength={1} />
              <path className="bml-thread-fill" d="M12 0 C 22 50, 2 100, 12 150 S 22 250, 12 300 S 2 370, 12 400" pathLength={1}
                style={{ strokeDashoffset: 1 - Math.min(1, progress) }} />
            </svg>

            <header className="bml-head">
              <div className="bml-brand"><Brand /></div>
              <h1>Connexion à Bamousso</h1>
              <p>Accédez à votre espace personnel ou entreprise.</p>
            </header>

            {location.state?.personalCreated === true && <p role="status" className="bml-status">Compte personnel créé. Connectez-vous pour continuer.</p>}
            {error && <div role="alert" className="bml-alert"><i />{error}</div>}

            <form onSubmit={handleSubmit(onSubmit)} className="bml-form" noValidate>
              <div className={`bml-field${emailDone ? ' is-done' : ''}`}>
                <label htmlFor="login-email">Adresse e-mail</label>
                <div className="bml-input">
                  <Mail aria-hidden="true" />
                  <input id="login-email" autoComplete="email" type="email" placeholder="nom@exemple.com"
                    {...register('email', { required: 'Email requis' })} />
                  <span className="bml-knot" aria-hidden="true" />
                </div>
                {errors.email && <span className="bml-error">{errors.email.message}</span>}
              </div>

              <div className={`bml-field${password.length > 0 ? ' is-done' : ''}`}>
                <div className="bml-label-row">
                  <label htmlFor="login-password">Mot de passe</label>
                  <Link to="/forgot-password" className="bml-forgot">Oublié ?</Link>
                </div>
                <div className="bml-input">
                  <Lock aria-hidden="true" />
                  <input id="login-password" autoComplete="current-password" type={showPassword ? 'text' : 'password'} placeholder="••••••••"
                    onKeyUp={watchCaps} onKeyDown={watchCaps}
                    {...register('password', { required: 'Mot de passe requis' })} />
                  <button type="button" className="bml-eye" aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    onClick={() => setShowPassword(!showPassword)}>
                    {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </button>
                </div>
                {capsLock && <span className="bml-hint" role="status">Majuscules activées</span>}
                {errors.password && <span className="bml-error">{errors.password.message}</span>}
              </div>

              <button type="submit" disabled={loading} className="bml-submit">
                {loading ? <span className="bml-spinner" aria-label="Connexion en cours" /> : <>Se connecter <ArrowRight aria-hidden="true" /></>}
              </button>
            </form>

            <p className="bml-foot">
              Pas encore de compte ? <Link to="/register">Choisir mon type de compte</Link>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};

export default Login;
