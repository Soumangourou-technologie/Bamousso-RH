import { useState, useEffect, type FormEvent } from 'react';
import { Plus, TrendingUp, TrendingDown, X, Landmark } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../utils/api';
import './accounting.css';

export interface CompanyTransaction {
  id: string;
  title: string;
  amount: number;
  type: 'INCOME' | 'EXPENSE';
  category: string;
  date: string;
  reference?: string;
}

const INCOME = 'var(--chromatic-success, #2f6b55)';
const EXPENSE = 'var(--chromatic-error, #c0392b)';
const emptyForm = { title: '', amount: '', type: 'INCOME', category: 'Vente', reference: '' };
const money = (value: number) => `${Number(value || 0).toLocaleString('fr-FR')} FCFA`;
const errorMessage = (error: any, fallback: string) => error?.response?.data?.message ?? fallback;

const TransactionList = ({ refreshTrigger, onChange }: { refreshTrigger?: number; onChange?: () => void }) => {
  const [transactions, setTransactions] = useState<CompanyTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formData, setFormData] = useState(emptyForm);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [flashId, setFlashId] = useState<string>();

  const fetchTransactions = async () => {
    try {
      const res = await api.get('/accounting/transactions');
      setTransactions(Array.isArray(res.data) ? res.data : []);
      setLoadError('');
    } catch (error) {
      setLoadError(errorMessage(error, 'Impossible de charger le registre.'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void fetchTransactions();
  }, [refreshTrigger]);

  const askConfirm = (event: FormEvent) => {
    event.preventDefault();
    setConfirming(true);
  };

  const submit = async () => {
    setSaving(true);
    try {
      const res = await api.post('/accounting/transactions', formData);
      if (res.data?.id) {
        setTransactions(list => [res.data, ...list.filter(item => item.id !== res.data.id)]);
        setFlashId(res.data.id);
      }
      setFormData(emptyForm);
      setConfirming(false);
      setIsFormOpen(false);
      toast.success('Opération enregistrée.');
      onChange?.();
      void fetchTransactions();
    } catch (error) {
      toast.error(errorMessage(error, "L'opération n'a pas pu être enregistrée."));
    } finally {
      setSaving(false);
    }
  };

  const isIncome = formData.type === 'INCOME';

  return (
    <section className="bm-acc-panel" aria-labelledby="bm-treso-title">
      <div className="bm-acc" style={{ gap: 18 }}>
        <div className="bm-acc-head">
          <div>
            <h2 id="bm-treso-title">Registre de trésorerie</h2>
            <p className="bm-acc-sub">Toutes les entrées et sorties d'argent de l'entreprise.</p>
          </div>
          <button type="button" className={`bm-acc-btn${isFormOpen ? ' is-ghost' : ''}`}
            onClick={() => { setIsFormOpen(open => !open); setConfirming(false); }}>
            {isFormOpen ? <><X size={16} /> Annuler</> : <><Plus size={16} /> Nouvelle opération</>}
          </button>
        </div>

        {isFormOpen && (
          <form className="bm-acc-form" onSubmit={askConfirm}>
            <fieldset disabled={saving || confirming} className="bm-acc-grid" style={{ border: 0, padding: 0, margin: 0 }}>
              <label>Type
                <select value={formData.type} onChange={e => setFormData({ ...formData, type: e.target.value })}>
                  <option value="INCOME">Entrée (recette)</option>
                  <option value="EXPENSE">Sortie (dépense)</option>
                </select>
              </label>
              <label>Motif
                <input required maxLength={140} value={formData.title} placeholder="ex. Vente boutique"
                  onChange={e => setFormData({ ...formData, title: e.target.value })} />
              </label>
              <label>Montant (FCFA)
                <input required type="number" inputMode="numeric" min={1} value={formData.amount}
                  onChange={e => setFormData({ ...formData, amount: e.target.value })} />
              </label>
              <label>Catégorie
                <input required maxLength={60} list="bm-treso-categories" value={formData.category}
                  onChange={e => setFormData({ ...formData, category: e.target.value })} />
                <datalist id="bm-treso-categories">
                  {['Vente', 'Prestation', 'Loyer', 'Salaire', 'Achat matériel', 'Transport', 'Impôts et taxes', 'Autre'].map(c => <option key={c} value={c} />)}
                </datalist>
              </label>
              <label>Référence (facultatif)
                <input maxLength={80} value={formData.reference} placeholder="N° de facture ou de reçu"
                  onChange={e => setFormData({ ...formData, reference: e.target.value })} />
              </label>
            </fieldset>
            {confirming ? (
              <div className="bm-acc-confirm" role="alertdialog" aria-label="Confirmer l'opération">
                <p>Enregistrer {isIncome ? 'une entrée' : 'une sortie'} de {money(Number(formData.amount))} pour « {formData.title} » ? Elle ne pourra plus être modifiée ni supprimée.</p>
                <div className="bm-acc-actions">
                  <button type="button" className="bm-acc-btn" disabled={saving} onClick={() => void submit()}>{saving ? 'Enregistrement…' : 'Oui, enregistrer'}</button>
                  <button type="button" className="bm-acc-btn is-ghost" disabled={saving} onClick={() => setConfirming(false)}>Modifier</button>
                </div>
              </div>
            ) : (
              <div className="bm-acc-actions"><button type="submit" className="bm-acc-btn">Vérifier et enregistrer</button></div>
            )}
          </form>
        )}

        {isLoading && <p role="status" className="bm-acc-sub">Chargement du registre…</p>}
        {loadError && <p role="alert" className="bm-acc-sub">{loadError} <button type="button" className="bm-acc-link" onClick={() => void fetchTransactions()}>Réessayer</button></p>}

        {!isLoading && !loadError && (transactions.length === 0 ? (
          <div className="bm-acc-empty"><Landmark size={32} /><span>Aucune opération enregistrée pour l'instant.</span></div>
        ) : (
          <ul className="bm-acc-list">
            {transactions.map(tx => {
              const income = tx.type === 'INCOME';
              const Icon = income ? TrendingUp : TrendingDown;
              return (
                <li key={tx.id} className={`bm-acc-row${flashId === tx.id ? ' bm-acc-flash' : ''}`} style={{ ['--tone' as string]: income ? INCOME : EXPENSE }}>
                  <span className="bm-acc-icon" aria-hidden="true"><Icon size={20} /></span>
                  <div className="bm-acc-main">
                    <strong>{tx.title}</strong>
                    <span className="bm-acc-meta">
                      <span>{new Date(tx.date).toLocaleDateString('fr-FR')}</span>
                      <span className="bm-acc-chip">{tx.category}</span>
                      {tx.reference && <span>Réf. {tx.reference}</span>}
                    </span>
                  </div>
                  <span className="bm-acc-amount"><span className="sr-only">{income ? 'Entrée' : 'Sortie'} </span>{income ? '+' : '−'}{money(tx.amount)}</span>
                </li>
              );
            })}
          </ul>
        ))}
      </div>
    </section>
  );
};

export default TransactionList;
