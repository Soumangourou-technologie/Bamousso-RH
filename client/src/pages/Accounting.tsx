import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Wallet, TrendingUp, TrendingDown, Download } from 'lucide-react';
import '../components/accounting/accounting.css';
import { useAuth } from '../context/AuthContext';
import { Navigate } from 'react-router-dom';
import api from '../utils/api';
import FneSales from '../components/accounting/FneSales';
import ExpenseList from '../components/accounting/ExpenseList';
import TransactionList from '../components/accounting/TransactionList';
import FinancingReportPanel from '../components/accounting/FinancingReportPanel';
import { saveAs } from 'file-saver';
import toast from 'react-hot-toast';

const Accounting = () => {
  const { user } = useAuth();
  const roleSeesTreasury = ['COMPANY_ADMIN', 'HR_MANAGER', 'HR_ASSISTANT', 'RH', 'COMPTABLE', 'SUPER_ADMIN'].includes(user?.role || '');
  const permissions = user?.permissions ?? [];
  const canSeeTreasury = roleSeesTreasury || permissions.includes('view_accounting') || permissions.includes('manage_accounting');
  const [activeTab, setActiveTab] = useState<'TRESO' | 'EXPENSES' | 'FNE' | 'PMU'>(canSeeTreasury ? 'TRESO' : 'EXPENSES');
  const [stats, setStats] = useState({ monthIncome: 0, monthExpense: 0, pendingExpenseReports: 0 });
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [exporting, setExporting] = useState(false);

  // Tout salarié peut ouvrir la page pour ses notes de frais ; la trésorerie reste réservée.
  const canViewAccounting = canSeeTreasury || Boolean(user?.companyId);

  const canIssueFne = user?.role === 'COMPANY_ADMIN' || user?.role === 'COMPTABLE';

  const fetchStats = async () => {
    try {
      const res = await api.get('/accounting/stats');
      setStats(res.data);
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    if (canViewAccounting) {
      void fetchStats();
    }
  }, [canViewAccounting, activeTab, refreshTrigger]); // Refresh stats when changing tab or trigger

  useEffect(() => {
    const handleGlobalRefresh = () => {
      setRefreshTrigger(prev => prev + 1);
    };
    window.addEventListener('app:refresh', handleGlobalRefresh);
    return () => window.removeEventListener('app:refresh', handleGlobalRefresh);
  }, []);

  if (!canViewAccounting) {
    return <Navigate to="/dashboard" replace />;
  }

  const solde = stats.monthIncome - stats.monthExpense;

  const handleExport = async () => {
    setExporting(true);
    let step = 'la récupération des écritures';
    try {
      const [txRes, expRes] = await Promise.all([
        api.get('/accounting/transactions'),
        api.get('/accounting/expenses')
      ]);
      const transactions: any[] = Array.isArray(txRes.data) ? txRes.data : (txRes.data?.data ?? []);
      const expenses: any[] = Array.isArray(expRes.data) ? expRes.data : (expRes.data?.data ?? []);

      // Chargée seulement au clic : la bibliothèque est lourde, et son import diffère
      // entre le site en ligne (module CommonJS) et la version de développement.
      step = 'la préparation du fichier Excel';
      const excel: any = await import('exceljs');
      const ExcelJS = excel.Workbook ? excel : (excel.default ?? excel);
      const wb = new ExcelJS.Workbook();
      wb.creator = 'Bamousso-RH';
      wb.lastModifiedBy = 'Bamousso-RH';
      wb.created = new Date();

      // Sheet 1: Trésorerie
      const wsTx = wb.addWorksheet('Trésorerie');
      wsTx.columns = [
        { header: 'Date', key: 'date', width: 15 },
        { header: 'Motif', key: 'title', width: 30 },
        { header: 'Type', key: 'type', width: 15 },
        { header: 'Catégorie', key: 'category', width: 20 },
        { header: 'Référence', key: 'reference', width: 20 },
        { header: 'Montant (FCFA)', key: 'amount', width: 20 }
      ];

      transactions.forEach((tx: any) => {
        wsTx.addRow({
          date: new Date(tx.date).toLocaleDateString(),
          title: tx.title,
          type: tx.type === 'INCOME' ? 'Entrée' : 'Sortie',
          category: tx.category,
          reference: tx.reference || '',
          amount: tx.amount
        });
      });

      // Sheet 2: Notes de Frais
      const wsExp = wb.addWorksheet('Notes de Frais');
      wsExp.columns = [
        { header: 'Date', key: 'date', width: 15 },
        { header: 'Employé', key: 'employee', width: 30 },
        { header: 'Motif', key: 'title', width: 30 },
        { header: 'Catégorie', key: 'category', width: 20 },
        { header: 'Statut', key: 'status', width: 15 },
        { header: 'Montant (FCFA)', key: 'amount', width: 20 }
      ];

      expenses.forEach((exp: any) => {
        wsExp.addRow({
          date: new Date(exp.createdAt).toLocaleDateString(),
          employee: exp.employee ? `${exp.employee.firstName ?? ''} ${exp.employee.lastName ?? ''}`.trim() : '—',
          title: exp.title,
          category: exp.category,
          status: exp.status,
          amount: exp.amount
        });
      });

      const buffer = await wb.xlsx.writeBuffer();
      const data = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      saveAs(data, `Export_Compta_${new Date().getMonth()+1}_${new Date().getFullYear()}.xlsx`);
      toast.success(transactions.length + expenses.length
        ? `Export prêt : ${transactions.length} écriture(s) et ${expenses.length} note(s) de frais.`
        : 'Export prêt. Il est vide pour l’instant : aucune écriture ni note de frais.');
    } catch (error: any) {
      console.error('Export comptable', error);
      const reason = error?.response?.data?.message ?? error?.message;
      toast.error(`L’export a échoué pendant ${step}.${reason ? ` Détail : ${reason}` : ''}`, { duration: 9000 });
    } finally {
      setExporting(false);
    }
  };

  const tabs = [
    ...(canSeeTreasury ? [{ id: 'TRESO' as const, label: 'Trésorerie' }] : []),
    { id: 'EXPENSES' as const, label: 'Notes de frais', badge: stats.pendingExpenseReports },
    ...(canIssueFne ? [{ id: 'FNE' as const, label: 'Factures FNE' }] : []),
    ...(canSeeTreasury ? [{ id: 'PMU' as const, label: 'Financement PMU' }] : []),
  ];
  const refreshStats = () => setRefreshTrigger(prev => prev + 1);

  return (
    <div className="bm-acc max-w-7xl mx-auto">
      <motion.header initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="bm-acc-head">
        <div>
          <h1>{canSeeTreasury ? 'Comptabilité' : 'Mes notes de frais'}</h1>
          <p className="bm-acc-sub">{canSeeTreasury ? 'Trésorerie, notes de frais, factures normalisées et dossier de financement, au même endroit.' : 'Déclarez vos dépenses professionnelles et suivez leur remboursement.'}</p>
        </div>
        {canSeeTreasury && (
          <button type="button" onClick={handleExport} disabled={exporting} className="bm-acc-btn is-ghost">
            <Download size={16} />
            {exporting ? 'Export…' : 'Exporter (Excel)'}
          </button>
        )}
      </motion.header>

      {canSeeTreasury && (
        <div className="bm-acc-stats">
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
            className="bm-acc-panel bm-acc-stat" style={{ ['--tone' as string]: 'var(--chromatic-success, #2f6b55)' }}>
            <TrendingUp size={26} />
            <small>Entrées du mois</small>
            <strong>{stats.monthIncome.toLocaleString('fr-FR')} FCFA</strong>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
            className="bm-acc-panel bm-acc-stat" style={{ ['--tone' as string]: 'var(--chromatic-error, #c0392b)' }}>
            <TrendingDown size={26} />
            <small>Sorties du mois</small>
            <strong>{stats.monthExpense.toLocaleString('fr-FR')} FCFA</strong>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
            className="bm-acc-panel bm-acc-stat" style={{ ['--tone' as string]: 'var(--chromatic-brand-primary)' }}>
            <Wallet size={26} />
            <small>Solde du mois</small>
            <strong className={solde < 0 ? 'is-neg' : 'is-pos'}>{solde > 0 ? '+' : ''}{solde.toLocaleString('fr-FR')} FCFA</strong>
          </motion.div>
        </div>
      )}

      {tabs.length > 1 && (
        <div role="tablist" aria-label="Rubriques de la comptabilité" className="bm-acc-tabs">
          {tabs.map(tab => (
            <button key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id} onClick={() => setActiveTab(tab.id)}>
              {tab.label}
              {'badge' in tab && tab.badge ? <span className="bm-acc-badge" aria-label={`${tab.badge} en attente`}>{tab.badge}</span> : null}
            </button>
          ))}
        </div>
      )}

      <motion.div key={activeTab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
        {activeTab === 'TRESO' && canSeeTreasury && <TransactionList refreshTrigger={refreshTrigger} onChange={refreshStats} />}
        {activeTab === 'EXPENSES' && <ExpenseList refreshTrigger={refreshTrigger} onChange={refreshStats} />}
        {activeTab === 'FNE' && canIssueFne && <FneSales />}
        {activeTab === 'PMU' && canSeeTreasury && <FinancingReportPanel refreshTrigger={refreshTrigger} />}
      </motion.div>
    </div>
  );
};

export default Accounting;
