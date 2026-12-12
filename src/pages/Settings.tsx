import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Bell, Camera, CreditCard, Database, Download, FileSpreadsheet, FileText, KeyRound, Loader2, LogOut, Moon, Palette, Pencil, Plus, ShieldCheck,
  Sun, Tags, Trash2, Upload, User, Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { LocalBackend } from '../lib/backend';
import { todayISO } from '../lib/dates';
import { isArtifact, isPages } from '../lib/runtime';
import { exportCSV, exportJSON, exportPDF, exportXLSX } from '../lib/export';
import type { Category, Currency, NotificationPrefs, Snapshot, TxType } from '../lib/types';
import { Card, CategoryBadge, ConfirmDialog, Field, PageHeader, Segmented, Toggle, cx, resizeImage } from '../components/ui';
import { Avatar } from '../components/Layout';
import { CategoryFormModal } from '../components/CategoryForm';
import { cardsOf } from '../lib/defaults';
import type { PaymentCard } from '../lib/types';
import { TransactionsDoc } from '../components/PdfDocuments';
import { useToast } from '../components/Toast';
import { Select } from '../components/pickers';

function Section({ id, icon: Icon, title, subtitle, children }: { id?: string; icon: typeof User; title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <Card className="scroll-mt-24">
      <div id={id} className="mb-5 flex items-start gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blush text-burgundy"><Icon className="h-4 w-4" /></span>
        <div><h2 className="font-semibold">{title}</h2>{subtitle && <p className="text-xs text-muted">{subtitle}</p>}</div>
      </div>
      {children}
    </Card>
  );
}

export default function SettingsPage() {
  const { data, saveSettings, deleteCategory, loadSampleData, wipeAll, restoreBackup } = useFinance();
  const { user, demo, updatePassword, signOut } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const s = data.settings;

  const [name, setName] = useState(s.display_name);
  const [savingName, setSavingName] = useState(false);
  const [catKind, setCatKind] = useState<TxType>('expense');
  const [catModal, setCatModal] = useState<{ open: boolean; editing: Category | null }>({ open: false, editing: null });
  const [deletingCat, setDeletingCat] = useState<Category | null>(null);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState<Snapshot | null>(null);
  const [sampleBusy, setSampleBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => setName(s.display_name), [s.display_name]);
  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [location.hash]);

  const cats = data.categories.filter((c) => c.kind === catKind).sort((a, b) => a.sort_order - b.sort_order);
  const usage = (id: string) => data.transactions.filter((t) => t.category_id === id).length;

  const doExport = async (kind: string) => {
    setExporting(kind);
    const stamp = todayISO();
    const txs = [...data.transactions].sort((a, b) => b.date.localeCompare(a.date));
    try {
      if (kind === 'csv') await exportCSV(txs, data.categories, `my-little-finance-${stamp}.csv`, cardsOf(data.settings));
      if (kind === 'xlsx') await exportXLSX(data, txs, `my-little-finance-${stamp}.xlsx`);
      if (kind === 'pdf') await exportPDF(<TransactionsDoc txs={txs} currency={s.currency} categories={data.categories} subtitle={`Tüm işlemler · ${txs.length} kayıt`} />, `my-little-finance-${stamp}.pdf`);
      if (kind === 'json') await exportJSON(data, `my-little-finance-yedek-${stamp}.json`);
      toast.show('Dosyan hazırlandı ♡');
    } catch (e) { toast.show('Dışa aktarma başarısız: ' + (e as Error).message, 'error'); } finally { setExporting(null); }
  };

  const onBackupFile = async (f: File) => {
    try {
      const parsed = JSON.parse(await f.text());
      const snap = (parsed?.app === 'my-little-finance' ? parsed.data : parsed) as Snapshot;
      if (!snap || !Array.isArray(snap.transactions) || !Array.isArray(snap.categories)) throw new Error('Bu dosya bir My Little Finance yedeği gibi görünmüyor.');
      setConfirmRestore(snap);
    } catch (e) { toast.show((e as Error).message || 'Yedek dosyası okunamadı.', 'error'); }
  };

  const setNotif = (k: keyof NotificationPrefs, v: boolean) => saveSettings({ notifications: { ...s.notifications, [k]: v } }).catch(() => undefined);

  return (
    <div>
      <PageHeader title="Ayarlar" subtitle="Uygulamayı kendine göre şekillendir." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Section icon={User} title="Profil">
          <div className="flex items-center gap-4">
            <Avatar name={name || user?.name || ''} url={s.avatar_url} size="h-16 w-16" />
            <div className="flex flex-wrap gap-2">
              <label className="btn-outline cursor-pointer px-3 py-2 text-xs">
                <Camera className="h-3.5 w-3.5" />Fotoğraf yükle
                <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                  const f = e.target.files?.[0]; e.target.value = '';
                  if (!f) return;
                  try { await saveSettings({ avatar_url: await resizeImage(f, 256) }); } catch (er) { toast.show((er as Error).message, 'error'); }
                }} />
              </label>
              {s.avatar_url && <button className="btn-ghost px-3 py-2 text-xs" onClick={() => saveSettings({ avatar_url: null }).catch(() => undefined)}>Kaldır</button>}
            </div>
          </div>
          <form className="mt-5 flex items-end gap-2" onSubmit={async (e) => {
            e.preventDefault(); setSavingName(true);
            try { await saveSettings({ display_name: name.trim() }); } catch { /* toast */ } finally { setSavingName(false); }
          }}>
            <Field label="Profil adı" className="flex-1"><input className="input" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></Field>
            <button className="btn-primary" disabled={savingName || name.trim() === s.display_name}>{savingName && <Loader2 className="h-4 w-4 animate-spin" />}Kaydet</button>
          </form>
          {!demo && user?.email && <p className="mt-3 text-xs text-muted">E-posta: {user.email}</p>}
        </Section>

        <Section icon={Palette} title="Görünüm ve tercihler">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div><p className="text-sm font-medium">Tema</p><p className="text-xs text-muted">Gündüz ya da gece, sana hangisi iyi gelirse</p></div>
              <Segmented value={s.theme} onChange={(v) => saveSettings({ theme: v }).catch(() => undefined)}
                options={[{ value: 'light', label: <span className="flex items-center gap-1"><Sun className="h-3.5 w-3.5" />Açık</span> }, { value: 'dark', label: <span className="flex items-center gap-1"><Moon className="h-3.5 w-3.5" />Koyu</span> }]} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <div><p className="text-sm font-medium">Para birimi</p><p className="text-xs text-muted">Varsayılan: Türk Lirası (₺). Tutarlar dönüştürülmez, yalnızca gösterim değişir.</p></div>
              <Select className="w-40" value={s.currency} onChange={(v) => saveSettings({ currency: v as Currency }).catch(() => undefined)} ariaLabel="Para birimi"
                options={[{ value: 'TRY', label: '₺ Türk Lirası' }, { value: 'EUR', label: '€ Euro' }, { value: 'USD', label: '$ ABD Doları' }, { value: 'GBP', label: '£ Sterlin' }]} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <div><p className="text-sm font-medium">Aylık başlangıç günü</p><p className="text-xs text-muted">Ör. maaşın ayın 15'inde yatıyorsa 15 seç; bütçe ve raporlar bu güne göre hesaplanır.</p></div>
              <Select className="w-24" value={String(s.month_start_day)} onChange={(v) => saveSettings({ month_start_day: Number(v) }).catch(() => undefined)} ariaLabel="Aylık başlangıç günü"
                options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} />
            </div>
          </div>
        </Section>

        <Section icon={Bell} title="Bildirim tercihleri" subtitle="Üst menüdeki zil simgesinde gösterilen hatırlatmalar">
          <div className="space-y-4">
            {([
              ['subscriptions', 'Abonelik ödemeleri', 'Ödeme tarihine 3 gün kala hatırlat'],
              ['budget', 'Bütçe bilgilendirmeleri', 'Bir kategori bütçesinin %85’ine ulaştığında nazikçe haber ver'],
              ['goals', 'Birikim hedefleri', 'Hedef tarihine 30 gün kala hatırlat'],
              ['monthlySummary', 'Aylık özet', 'Yeni ayın ilk günlerinde geçen ayın özetini göster'],
            ] as Array<[keyof NotificationPrefs, string, string]>).map(([k, l, h]) => (
              <div key={k} className="flex items-center justify-between gap-3">
                <div><p className="text-sm font-medium">{l}</p><p className="text-xs text-muted">{h}</p></div>
                <Toggle checked={s.notifications[k]} onChange={(v) => setNotif(k, v)} label={l} />
              </div>
            ))}
          </div>
        </Section>

        <CardsSection />

        <Section id="kategoriler" icon={Tags} title="Kategori yönetimi">
          <div className="mb-4 flex items-center justify-between">
            <Segmented size="sm" value={catKind} onChange={setCatKind} options={[{ value: 'expense', label: 'Gider' }, { value: 'income', label: 'Gelir' }]} />
            <button className="btn-soft px-3 py-1.5 text-xs" onClick={() => setCatModal({ open: true, editing: null })}><Plus className="h-3.5 w-3.5" />Yeni kategori</button>
          </div>
          <div className="scrollbar-thin -mx-2 max-h-80 divide-y divide-line/70 overflow-y-auto">
            {cats.map((c) => (
              <div key={c.id} className="flex items-center gap-3 px-2 py-2">
                <CategoryBadge category={c} size="sm" />
                <span className="flex-1 text-sm font-medium">{c.name}</span>
                <span className="text-xs text-muted">{usage(c.id)} işlem</span>
                <button className="icon-btn h-8 w-8" onClick={() => setCatModal({ open: true, editing: c })} aria-label="Düzenle"><Pencil className="h-3.5 w-3.5" /></button>
                <button className="icon-btn h-8 w-8 hover:text-danger" onClick={() => setDeletingCat(c)} aria-label="Sil"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
          </div>
        </Section>

        <Section icon={Download} title="Verileri dışa aktarma" subtitle="Tüm işlemlerini istediğin formatta indir">
          <div className="grid gap-2 sm:grid-cols-3">
            {([['xlsx', 'Excel (.xlsx)', FileSpreadsheet], ['csv', 'CSV', FileText], ['pdf', 'PDF', Download]] as const).map(([k, l, I]) => (
              <button key={k} className="btn-outline" onClick={() => doExport(k)} disabled={!!exporting || !data.transactions.length}>
                {exporting === k ? <Loader2 className="h-4 w-4 animate-spin" /> : <I className="h-4 w-4" />}{l}
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">Aylık PDF raporları için Raporlar sayfasındaki “PDF rapor” düğmesini kullanabilirsin.</p>
        </Section>

        <Section icon={Database} title="Yedekleme" subtitle="Tüm verilerinin tek dosyalık yedeği">
          <div className="flex flex-wrap gap-2">
            <button className="btn-outline" onClick={() => doExport('json')} disabled={!!exporting}>{exporting === 'json' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}Yedek indir</button>
            <button className="btn-outline" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" />Yedekten geri yükle</button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onBackupFile(f); }} />
          </div>
          <p className="mt-3 text-xs text-muted">Geri yükleme mevcut verilerini silmez; yedekteki kayıtları hesabına ekler. Aynı isimli kategoriler birleştirilir.</p>
          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
            {!isArtifact && !isPages && <button className="btn-ghost text-xs" disabled={sampleBusy} onClick={async () => { setSampleBusy(true); try { await loadSampleData(); } catch { /* toast */ } finally { setSampleBusy(false); } }}>
              {sampleBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}Örnek verileri yükle
            </button>}
            {demo && <button className="btn-ghost text-xs" onClick={() => { LocalBackend.reset(); window.location.reload(); }}>Demo verisini sıfırla</button>}
          </div>
        </Section>

        <Section icon={ShieldCheck} title="Hesap güvenliği">
          {isPages ? (
            <p className="text-sm text-muted">Bu sürümde verilerin yalnızca bu tarayıcıda, bu cihazda saklanır; başka bir cihazdan görünmez. Tarayıcı verilerini (çerezler ve site verileri) temizlersen kayıtların da silinir. Düzenli olarak “Yedek indir” ile yedek alman, başka bir cihaza geçerken de “Yedekten geri yükle”yi kullanman önerilir.</p>
          ) : isArtifact ? (
            <p className="text-sm text-muted">Bu sayfaya Claude hesabınla giriş yapıyorsun; şifre ve oturum güvenliğin Claude hesabın üzerinden yönetilir. Verilerin yalnızca senin erişebildiğin özel bir alanda saklanır — sayfanın sahibi dahil kimse göremez.</p>
          ) : demo ? (
            <p className="text-sm text-muted">Demo modunda hesap yoktur. Supabase bağlantısı kurulduğunda e-posta ve şifreyle güvenli giriş, şifre değiştirme ve satır düzeyi güvenlik (RLS) etkinleşir.</p>
          ) : (
            <form className="space-y-3" onSubmit={async (e) => {
              e.preventDefault();
              if (pw.length < 8) return toast.show('Yeni şifren en az 8 karakter olmalı.', 'error');
              if (pw !== pw2) return toast.show('Şifreler eşleşmiyor.', 'error');
              setPwBusy(true);
              try { await updatePassword(pw); setPw(''); setPw2(''); toast.show('Şifren güncellendi'); } catch (er) { toast.show((er as Error).message, 'error'); } finally { setPwBusy(false); }
            }}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Yeni şifre"><input type="password" className="input" value={pw} autoComplete="new-password" onChange={(e) => setPw(e.target.value)} /></Field>
                <Field label="Yeni şifre (tekrar)"><input type="password" className="input" value={pw2} autoComplete="new-password" onChange={(e) => setPw2(e.target.value)} /></Field>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="btn-primary" disabled={pwBusy || !pw}>{pwBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}Şifreyi güncelle</button>
                <button type="button" className="btn-outline" onClick={() => signOut()}><LogOut className="h-4 w-4" />Çıkış yap</button>
              </div>
            </form>
          )}
        </Section>

        <Section icon={Trash2} title="Verileri temizle">
          <p className="text-sm text-muted">Tüm işlemlerin, bütçelerin, hedeflerin ve aboneliklerin kalıcı olarak silinir. Kategorilerin ve ayarların korunur. Önce bir yedek indirmeni öneririz.</p>
          <button className={cx('btn mt-4 border border-danger/30 text-danger hover:bg-danger/10')} onClick={() => setConfirmWipe(true)}>
            <Trash2 className="h-4 w-4" />Tüm finansal verilerimi sil
          </button>
        </Section>
      </div>

      <CategoryFormModal open={catModal.open} kind={catModal.editing ? undefined : catKind} editing={catModal.editing} onClose={() => setCatModal({ open: false, editing: null })} />
      <ConfirmDialog open={!!deletingCat} title="Kategoriyi sil" onClose={() => setDeletingCat(null)}
        message={`“${deletingCat?.name}” kategorisini silmek istediğine emin misin? ${deletingCat && usage(deletingCat.id) ? `Bu kategorideki ${usage(deletingCat.id)} işlem silinmez, “Kategorisiz” olarak kalır.` : ''}`}
        onConfirm={() => deleteCategory(deletingCat!.id)} />
      <ConfirmDialog open={confirmWipe} title="Tüm verileri sil" confirmLabel="Evet, kalıcı olarak sil" onClose={() => setConfirmWipe(false)}
        message={`${data.transactions.length} işlem, ${data.savings_goals.length} hedef, ${data.subscriptions.length} abonelik ve ${data.monthly_budgets.length} bütçe kalıcı olarak silinecek. Bu işlem geri alınamaz.`}
        onConfirm={() => wipeAll()} />
      <ConfirmDialog open={!!confirmRestore} title="Yedeği geri yükle" confirmLabel="Geri yükle" onClose={() => setConfirmRestore(null)}
        message={`Yedekte ${confirmRestore?.transactions.length ?? 0} işlem, ${confirmRestore?.savings_goals?.length ?? 0} hedef ve ${confirmRestore?.subscriptions?.length ?? 0} abonelik var. Bunlar mevcut verilerine eklenecek. Devam edilsin mi?`}
        onConfirm={async () => { await restoreBackup(confirmRestore!); }} />
    </div>
  );
}

/** Kartlarım: harcama eklerken ödeme yöntemi olarak seçilebilen kartlar */
function CardsSection() {
  const { data, saveSettings } = useFinance();
  const toast = useToast();
  const cards = cardsOf(data.settings);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<PaymentCard['kind']>('credit_card');
  const [busy, setBusy] = useState(false);
  const used = (id: string) => data.transactions.filter((t) => t.card_id === id).length;

  const save = async (next: PaymentCard[]) => {
    setBusy(true);
    try { await saveSettings({ cards: next }); } catch (e) { toast.show((e as Error).message, 'error'); } finally { setBusy(false); }
  };

  return (
    <Section icon={CreditCard} title="Kartlarım" subtitle="Hesap kesim günü, son ödeme günü ve limit için Kartlarım sayfasındaki “Düzenle”yi kullanabilirsin">
      <div className="-mx-2 divide-y divide-line/70">
        {cards.length === 0 && <p className="px-2 py-3 text-sm text-muted">Henüz kart eklemedin.</p>}
        {cards.map((c) => (
          <div key={c.id} className="flex items-center gap-3 px-2 py-2">
            <span className={cx('flex h-8 w-8 items-center justify-center rounded-lg', c.kind === 'credit_card' ? 'bg-burgundy text-white' : 'bg-blush text-burgundy')}>
              <CreditCard className="h-4 w-4" />
            </span>
            <div className="flex-1">
              <p className="text-sm font-medium">{c.name}</p>
              <p className="text-xs text-muted">{c.kind === 'credit_card' ? 'Kredi kartı' : 'Banka kartı'} · {used(c.id)} işlem</p>
            </div>
            <button className="icon-btn h-8 w-8 hover:text-danger" disabled={busy} aria-label={`${c.name} kartını kaldır`}
              title={used(c.id) ? 'Bu kartla yapılan işlemler silinmez; yalnızca kart listeden kalkar.' : 'Kartı kaldır'}
              onClick={() => save(cards.filter((x) => x.id !== c.id))}>
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
      <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        await save([...cards, { id: 'card-' + Date.now().toString(36), name: name.trim(), kind }]);
        setName('');
      }}>
        <Field label="Kart adı" className="min-w-40 flex-1"><input className="input" value={name} maxLength={40} placeholder="ör. Garanti Bonus" onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Türü">
          <Select className="w-40" value={kind} onChange={(v) => setKind(v as PaymentCard['kind'])} ariaLabel="Kart türü"
            options={[{ value: 'credit_card', label: 'Kredi kartı' }, { value: 'debit_card', label: 'Banka kartı' }]} />
        </Field>
        <button className="btn-primary" disabled={busy || !name.trim()}><Plus className="h-4 w-4" />Ekle</button>
      </form>
    </Section>
  );
}
