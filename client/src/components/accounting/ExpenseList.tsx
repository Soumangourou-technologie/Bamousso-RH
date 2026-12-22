import { useState, useEffect, type FormEvent } from 'react';
import { CheckCircle, XCircle, Clock, Banknote, Plus, Receipt, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import './accounting.css';

export interface ExpenseReport {
  id: string;
  title: string;
  amount: number;
  date: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAID';
  category: string;
  description?: string;
  receiptUrl?: string;
  employee: { firstName: string; lastName: string; jobTitle: string | null } | null;
  approvedBy?: { firstName: string; lastName: string } | null;
  createdAt: string;
}

const STATUS = {
  PENDING: { label: 'En attente', icon: Clock, tone: 'var(--chromatic-warning, #b7791f)' },
  APPROVED: { label: 'Approuvée', icon: CheckCircle, tone: 'var(--bm-acc-blue)' },
  PAID: { label: 'Remboursée', icon: Banknote, tone: 'var(--chromatic-success, #2f6b55)' },
  REJECTED: { label: 'Rejetée', icon: XCircle, tone: 'var(--chromatic-error, #c0392b)' },
} as const;

const NEXT_LABEL: Record<string, string> = { APPROVED: 'approuver', REJECTED: 'rejeter', PAID: 'marquer comme remboursée' };
const CATEGORIES = [
  ['DÉPLACEMENT', 'Déplacement / Transport'],
  ['REPAS', 'Repas'],
  ['MATÉRIEL', 'Matériel / Fournitures'],
  ['AUTRE', 'Autre'],
];
const emptyForm = { title: '', amount: '', category: 'DÉPLACEMENT', description: '' };
const money = (value: number) => `${Number(value || 0).toLocaleString('fr-FR')} FCFA`;
const errorMessage = (error: any, fallback: string) => error?.response?.data?.message ?? fallback;

const ExpenseList = ({ refreshTrigger, onChange }: { refreshTrigger?: number; onChange?: () => void }) => {
  const { user } = useAuth();
  const [expenses, setExpenses] = useState<ExpenseReport[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formData, setFormData] = useState(emptyForm);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingAction, setPendingAction] = useState<{ id: string; status: string } | null>(null);
  const [flashId, setFlashId] = useState<string>();

  const canManage = ['COMPANY_ADMIN', 'HR_MANAGER', 'HR_ASSISTANT', 'RH', 'COMPTABLE', 'SUPER_ADMIN'].includes(user?.role || '')
    || Boolean(user?.permissions?.some(p => p === 'manage_expenses' || p === 'manage_accounting'));

  const fetchExpenses = async () => {
    try {
      const res = await api.get('/accounting/expenses');
      setExpenses(Array.isArray(res.data) ? res.data : []);
      setLoadError('');
    } catch (error) {
      setLoadError(errorMessage(error, 'Impossible de charger les notes de frais.'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void fetchExpenses();
  }, [refreshTrigger]);

  // Les fenêtres window.confirm enchaînées sont bloquées en silence par les navigateurs mobiles :
  // la note n'était alors jamais envoyée. La confirmation se fait maintenant dans la page.
  const askConfirm = (event: FormEvent) => {
    event.preventDefault();
    setConfirming(true);
  };

  const submit = async () => {
    setSaving(true);
    try {
      const res = await api.post('/accounting/expenses', formData);
      const created: ExpenseReport = {
        ...res.data,
        employee: res.data?.employee ?? (user ? { firstName: user.firstName, lastName: user.lastName, jobTitle: null } : null),
      };
      setExpenses(list => [created, ...list.filter(item => item.id !== created.id)]);
      setFlashId(created.id);
      setFormData(emptyForm);
      setConfirming(false);
      setIsFormOpen(false);
      toast.success('Note de frais envoyée. Elle apparaît en tête de liste.');
      onChange?.();
      void fetchExpenses();
    } catch (error) {
      toast.error(errorMessage(error, "La note de frais n'a pas pu être envoyée."));
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async () => {
    if (!pendingAction) return;
    setSaving(true);
    try {
      await api.patch(`/accounting/expenses/${pendingAction.id}/status`, { status: pendingAction.status });
      toast.success('Statut mis à jour.');
      setPendingAction(null);
      onChange?.();
      await fetchExpenses();
    } catch (error) {
      toast.error(errorMessage(error, 'Erreur lors de la mise à jour.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bm-acc-panel" aria-labelledby="bm-expenses-title">
      <div className="bm-acc" style={{ gap: 18 }}>
        <div className="bm-acc-head">
          <div>
            <h2 id="bm-expenses-title">Notes de frais</h2>
            <p className="bm-acc-sub">{canManage ? 'Validez et remboursez les dépenses avancées par vos équipes.' : 'Déclarez vos dépenses professionnelles pour remboursement.'}</p>
          </div>
          <button type="button" className={`bm-acc-btn${isFormOpen ? ' is-ghost' : ''}`}
            onClick={() => { setIsFormOpen(open => !open); setConfirming(false); }}>
            {isFormOpen ? <><X size={16} /> Annuler</> : <><Plus size={16} /> Nouvelle note</>}
          </button>
        </div>

        {isFormOpen && (
          <form className="bm-acc-form" onSubmit={askConfirm}>
            <fieldset disabled={saving || confirming} className="bm-acc-grid" style={{ border: 0, padding: 0, margin: 0 }}>
              <label>Motif
                <input required maxLength={140} value={formData.title} placeholder="ex. Taxi rendez-vous client"
                  onChange={e => setFormData({ ...formData, title: e.target.value })} />
              </label>
              <label>Montant (FCFA)
                <input required type="number" inputMode="numeric" min={1} value={formData.amount}
                  onChange={e => setFormData({ ...formData, amount: e.target.value })} />
              </label>
              <label>Catégorie
                <select value={formData.category} onChange={e => setFormData({ ...formData, category: e.target.value })}>
                  {CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label style={{ gridColumn: '1 / -1' }}>Précisions (facultatif)
                <textarea maxLength={1000} value={formData.description}
                  onChange={e => setFormData({ ...formData, description: e.target.value })} />
              </label>
            </fieldset>
            {confirming ? (
              <div className="bm-acc-confirm" role="alertdialog" aria-label="Confirmer l'envoi">
                <p>Envoyer « {formData.title} » pour {money(Number(formData.amount))} ? Une fois envoyée, la note ne peut plus être modifiée.</p>
                <div className="bm-acc-actions">
                  <button type="button" className="bm-acc-btn" disabled={saving} onClick={() => void submit()}>{saving ? 'Envoi…' : 'Oui, envoyer'}</button>
                  <button type="button" className="bm-acc-btn is-ghost" disabled={saving} onClick={() => setConfirming(false)}>Modifier</button>
                </div>
              </div>
            ) : (
              <div className="bm-acc-actions"><button type="submit" className="bm-acc-btn">Vérifier et envoyer</button></div>
            )}
          </form>
        )}

        {isLoading && <p role="status" className="bm-acc-sub">Chargement des notes de frais…</p>}
        {loadError && <p role="alert" className="bm-acc-sub">{loadError} <button type="button" className="bm-acc-link" onClick={() => void fetchExpenses()}>Réessayer</button></p>}

        {!isLoading && !loadError && (expenses.length === 0 ? (
          <div className="bm-acc-empty"><Receipt size={32} /><span>Aucune note de frais pour l'instant.</span></div>
        ) : (
          <ul className="bm-acc-list">
            {expenses.map(exp => {
              const status = STATUS[exp.status] ?? STATUS.PENDING;
              const StatusIcon = status.icon;
              const name = exp.employee ? `${exp.employee.firstName} ${exp.employee.lastName}` : 'Employé supprimé';
              const acting = pendingAction?.id === exp.id;
              return (
                <li key={exp.id} className={`bm-acc-row${flashId === exp.id ? ' bm-acc-flash' : ''}`} style={{ ['--tone' as string]: status.tone }}>
                  <span className="bm-acc-icon"><Receipt size={20} /></span>
                  <div className="bm-acc-main">
                    <strong>{exp.title}</strong>
                    <span className="bm-acc-meta">
                      {canManage && <span>{name}</span>}
                      <span>{new Date(exp.date || exp.createdAt).toLocaleDateString('fr-FR')}</span>
                      <span className="bm-acc-chip">{exp.category}</span>
                    </span>
                    {acting && (
                      <div className="bm-acc-confirm" role="alertdialog" style={{ marginTop: 8 }}>
                        <p>Confirmer : {NEXT_LABEL[pendingAction.status]} cette note de {money(exp.amount)} ? Cette décision est définitive.</p>
                        <div className="bm-acc-actions">
                          <button type="button" className="bm-acc-btn" disabled={saving} onClick={() => void changeStatus()}>{saving ? 'Enregistrement…' : 'Confirmer'}</button>
                          <button type="button" className="bm-acc-btn is-ghost" disabled={saving} onClick={() => setPendingAction(null)}>Annuler</button>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="bm-acc-side">
                    <span className="bm-acc-amount" style={{ ['--tone' as string]: 'var(--chromatic-text-primary)' }}>{money(exp.amount)}</span>
                    <span className="bm-acc-status"><StatusIcon size={13} /> {status.label}</span>
                    {canManage && !acting && (
                      <span className="bm-acc-row-actions">
                        {exp.status === 'PENDING' && <>
                          <button type="button" className="bm-acc-link" style={{ ['--tone' as string]: STATUS.APPROVED.tone }} onClick={() => setPendingAction({ id: exp.id, status: 'APPROVED' })}>Approuver</button>
                          <button type="button" className="bm-acc-link" style={{ ['--tone' as string]: STATUS.REJECTED.tone }} onClick={() => setPendingAction({ id: exp.id, status: 'REJECTED' })}>Rejeter</button>
                        </>}
                        {exp.status === 'APPROVED' && (
                          <button type="button" className="bm-acc-link" style={{ ['--tone' as string]: STATUS.PAID.tone }} onClick={() => setPendingAction({ id: exp.id, status: 'PAID' })}>Marquer remboursée</button>
                        )}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ))}
      </div>
    </section>
  );
};

export default ExpenseList;
