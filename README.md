# My Little Finance ♡

Kişisel gelir, gider, bütçe, birikim hedefi ve abonelik takibi için Türkçe, responsive bir web uygulaması.

**Teknolojiler:** React 19 · TypeScript · Vite · Tailwind CSS · Recharts · Lucide · Supabase (PostgreSQL + Auth + RLS)

## Hızlı başlangıç

```powershell
npm install
npm run dev
```

`http://localhost:5173` adresini aç. `.env` dosyası yoksa uygulama **demo modunda** açılır: örnek verilerle çalışır ve
veriler yalnızca bu tarayıcının `localStorage` alanında tutulur. Kalıcı, hesaba bağlı kullanım için Supabase'i bağla.

## Supabase kurulumu

1. [supabase.com](https://supabase.com) üzerinde yeni bir proje oluştur.
2. **SQL Editor**'da `supabase/migrations/0001_init.sql` dosyasının içeriğini çalıştır. Bu; tabloları, indeksleri,
   tekrar önleyici benzersiz indeksleri ve her tablo için Row Level Security politikalarını oluşturur.
3. **Project Settings → API** ekranından URL ve `anon` anahtarını alıp proje kökünde `.env` oluştur:

   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=...
   ```
4. **Authentication → URL Configuration** altında Site URL'yi uygulamanın adresine ayarla (şifre sıfırlama bağlantıları için).
5. `npm run dev` ile yeniden başlat. Kayıt ol ekranından hesap oluştur; ilk girişte varsayılan kategoriler otomatik eklenir.
   Ayarlar → Yedekleme bölümündeki “Örnek verileri yükle” ile hesabını örnek verilerle doldurabilirsin.

## Veri modeli

| Tablo | İçerik |
| --- | --- |
| `user_settings` | Profil adı, fotoğraf, para birimi, tema, aylık başlangıç günü, bildirim tercihleri |
| `categories` | Gelir/gider kategorileri (varsayılan + kullanıcı tanımlı) |
| `transactions` | Gelir ve giderler; ödeme yöntemi, harcama türü, açıklama, günlük notu, tekrar bilgisi |
| `monthly_budgets` | Aylık plan (gelir, planlanan gider, birikim hedefi) ve kategori limitleri |
| `savings_goals` / `savings_contributions` | Birikim hedefleri ve para ekleme/çekme hareketleri |
| `subscriptions` | Abonelikler, sıklık, sonraki ödeme tarihi, aktif/pasif |

Kullanıcı tablosu Supabase Auth'un `auth.users` tablosudur; her satır `user_id` ile ona bağlıdır ve RLS
yalnızca `auth.uid() = user_id` olan satırlara erişime izin verir. Ek bir tetikleyici, bir kullanıcının başka
bir kullanıcıya ait kategori/hedef/aboneliğe referans vermesini engeller.

## Hesaplama kuralları

- **Tutarlar kuruş cinsinden tam sayı** (`bigint`) olarak saklanır ve tüm toplamlar tam sayıyla yapılır; kayan nokta hatası oluşmaz.
- **Kalan bakiye** = Toplam gelir − Toplam gider.
- **Toplam birikim** = hedeflere eklenen/çekilen tutarlar + “Birikim / yatırım” türünde girilmiş ve bir hedefe bağlanmamış giderler.
  Bir gider bir hedefe bağlanırsa tutar yalnızca hedef hareketi olarak sayılır; böylece aynı para iki kez sayılmaz.
- **Tekrarlayan gelir/giderler** uygulama açıldığında eksik aylar için üretilir. `(recurrence_source_id, occurrence_month)`
  üzerindeki benzersiz indeks aynı ayın iki kez oluşturulmasını veritabanı düzeyinde engeller.
- **Abonelik “Ödendi”** gidere dönüştürülür ve sonraki ödeme tarihi ilerletilir; `(subscription_id, date)` benzersiz indeksi çift kaydı önler.
- **Aylık başlangıç günü** 1'den farklıysa (ör. 15), “Aralık” dönemi 15 Aralık – 14 Ocak olarak hesaplanır.

## Komutlar

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` | Tür denetimi + üretim derlemesi (`dist/`) |
| `npm run preview` | Derlenmiş sürümü önizle |

## Yayına alma (Vercel)

1. [vercel.com](https://vercel.com) üzerinde GitHub hesabınla giriş yap → **Add New… → Project** → `my-little-finance` reposunu içe aktar.
2. Ayarlar `vercel.json` dosyasından otomatik gelir (Vite, `npm run build`, `dist`). Sayfa yenilemelerinde rotalar `index.html`'e yönlenir.
3. Supabase kullanacaksan **Environment Variables** bölümüne `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` ekle. Eklemezsen site demo modunda açılır.
4. **Deploy**. Sonraki her `git push` otomatik olarak yeniden yayınlanır.
