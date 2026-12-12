"use client";

import { BLIN9_LANGUAGES, useGlobalLanguage, type Blin9Language } from "@/components/GlobalLanguageProvider";
import Link from "next/link";
import Blin9Logo from "@/components/Blin9Logo";

const copy: Record<Blin9Language, { title: string; description: string; saved: string }> = {
  en: { title: "Language & Region", description: "Choose the language used across your BLIN9 workspace. Your choice is applied immediately and saved to your account when you are signed in.", saved: "Your language preference is applied automatically across BLIN9." },
  id: { title: "Bahasa & Wilayah", description: "Pilih bahasa untuk seluruh ruang kerja BLIN9. Pilihan langsung diterapkan dan disimpan ke akun saat Anda masuk.", saved: "Pilihan bahasa otomatis berlaku di seluruh BLIN9." },
  "zh-CN": { title: "语言与地区", description: "选择整个 BLIN9 工作空间使用的语言。选择后立即生效，并在登录时保存到账户。", saved: "语言偏好会自动应用于整个 BLIN9。" },
  ja: { title: "言語と地域", description: "BLIN9 ワークスペース全体で使用する言語を選択します。選択はすぐに反映され、ログイン中はアカウントに保存されます。", saved: "言語設定は BLIN9 全体に自動的に適用されます。" },
  ko: { title: "언어 및 지역", description: "BLIN9 전체 작업 공간에서 사용할 언어를 선택하세요. 선택 즉시 적용되며 로그인 상태에서는 계정에 저장됩니다.", saved: "언어 설정은 BLIN9 전체에 자동 적용됩니다." },
  es: { title: "Idioma y región", description: "Elige el idioma de todo tu espacio de trabajo BLIN9. Se aplica de inmediato y se guarda en tu cuenta cuando inicias sesión.", saved: "Tu idioma se aplica automáticamente en todo BLIN9." },
  fr: { title: "Langue et région", description: "Choisissez la langue de tout votre espace BLIN9. Votre choix est appliqué immédiatement et enregistré sur votre compte lorsque vous êtes connecté.", saved: "Votre langue est automatiquement appliquée dans tout BLIN9." },
  ar: { title: "اللغة والمنطقة", description: "اختر اللغة المستخدمة في مساحة عمل BLIN9 بالكامل. يتم تطبيق اختيارك فورًا وحفظه في حسابك عند تسجيل الدخول.", saved: "يتم تطبيق تفضيل اللغة تلقائيًا في BLIN9 بالكامل." },
  fil: { title: "Wika at Rehiyon", description: "Piliin ang wikang gagamitin sa buong BLIN9 workspace. Agad itong ilalapat at ise-save sa iyong account kapag naka-sign in.", saved: "Awtomatikong ginagamit ang napiling wika sa buong BLIN9." },
  vi: { title: "Ngôn ngữ và khu vực", description: "Chọn ngôn ngữ cho toàn bộ không gian làm việc BLIN9. Lựa chọn được áp dụng ngay và lưu vào tài khoản khi bạn đăng nhập.", saved: "Ngôn ngữ đã chọn được tự động áp dụng trên toàn BLIN9." },
  km: { title: "ភាសា និងតំបន់", description: "ជ្រើសរើសភាសាសម្រាប់កន្លែងធ្វើការ BLIN9 ទាំងមូល។ ជម្រើសរបស់អ្នកត្រូវបានអនុវត្តភ្លាមៗ និងរក្សាទុកក្នុងគណនីនៅពេលចូល។", saved: "ភាសាដែលបានជ្រើសរើសនឹងអនុវត្តដោយស្វ័យប្រវត្តិនៅទូទាំង BLIN9។" },
};

export default function SettingsPage() {
  const { language, setLanguage, t } = useGlobalLanguage();
  const text = copy[language];

  return (
    <main className="blin9-settings-page min-h-screen bg-[#07111f] px-5 py-12 text-white">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between gap-4"><Link href="/feed" aria-label="BLIN9 home" className="rounded-xl border border-blue-300/15 bg-[#101d30] px-4 py-3"><Blin9Logo className="text-2xl" /></Link><Link href="/feed" className="rounded-full border border-white/10 px-4 py-2 text-sm text-blue-200 hover:bg-white/5">← Feed</Link></div>
        <p className="mt-8 text-xs font-semibold tracking-[0.28em] text-blue-400">BLIN9 SETTINGS</p>
        <h1 className="mt-3 text-3xl font-bold md:text-4xl">{text.title}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">{text.description}</p>

        <section className="mt-8 rounded-2xl border border-white/10 bg-[#0c192a] p-5 md:p-7">
          <label htmlFor="blin9-language-setting" className="mb-3 block text-sm font-semibold text-white">
            {t("chooseLanguage")}
          </label>
          <select
            id="blin9-language-setting"
            value={language}
            onChange={(event) => setLanguage(event.target.value as Blin9Language)}
            className="w-full rounded-xl border border-blue-400/30 bg-[#07111f] px-4 py-4 text-sm text-white outline-none focus:border-blue-400"
          >
            {BLIN9_LANGUAGES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.flag} {item.native} — {item.label}
              </option>
            ))}
          </select>
          <p className="mt-4 text-xs leading-5 text-emerald-300" role="status">{text.saved}</p>
        </section>
      </div>
    </main>
  );
}
