"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export const BLIN9_LANGUAGES = [
  { code: "id", label: "Bahasa Indonesia", native: "Indonesia", flag: "🇮🇩" },
  { code: "en", label: "English", native: "English", flag: "🇬🇧" },
  { code: "zh-CN", label: "Chinese (Simplified)", native: "简体中文", flag: "🇨🇳" },
  { code: "ja", label: "Japanese", native: "日本語", flag: "🇯🇵" },
  { code: "ko", label: "Korean", native: "한국어", flag: "🇰🇷" },
  { code: "es", label: "Spanish", native: "Español", flag: "🇪🇸" },
  { code: "fr", label: "French", native: "Français", flag: "🇫🇷" },
  { code: "ar", label: "Arabic", native: "العربية", flag: "🇸🇦" },
  { code: "fil", label: "Filipino", native: "Filipino", flag: "🇵🇭" },
  { code: "vi", label: "Vietnamese", native: "Tiếng Việt", flag: "🇻🇳" },
  { code: "km", label: "Khmer", native: "ភាសាខ្មែរ", flag: "🇰🇭" },
] as const;

export type Blin9Language = (typeof BLIN9_LANGUAGES)[number]["code"];
type Dictionary = Record<string, string>;

const dictionaries: Record<Blin9Language, Dictionary> = {
  en: {
    home:"Home", ecosystem:"Ecosystem", about:"About", signIn:"Sign In", signOut:"Sign Out",
    createAccount:"Create Account", welcomeBack:"Welcome back.", email:"Email address", password:"Password",
    enterPassword:"Enter your password", signingIn:"Signing in...", newTo:"New to BLIN9?",
    createYourAccount:"Create your account.", fullName:"Full name", confirmPassword:"Confirm password",
    creatingAccount:"Creating account...", alreadyHave:"Already have an account?", getStarted:"Get Started",
    explore:"Explore Ecosystem", dashboard:"Dashboard", feed:"Feed", market:"Market", connect:"Connect",
    circle:"Circle", hub:"Hub", chat:"Chat", meet:"Meet", ads:"Ads", logistics:"Logistics", finance:"Finance",
    chooseLanguage:"Choose website language", globalNetwork:"Global Network",
  },
  id: {
    home:"Beranda", ecosystem:"Ekosistem", about:"Tentang", signIn:"Masuk", signOut:"Keluar",
    createAccount:"Buat Akun", welcomeBack:"Selamat datang kembali.", email:"Alamat email", password:"Kata sandi",
    enterPassword:"Masukkan kata sandi", signingIn:"Sedang masuk...", newTo:"Baru di BLIN9?",
    createYourAccount:"Buat akun Anda.", fullName:"Nama lengkap", confirmPassword:"Konfirmasi kata sandi",
    creatingAccount:"Membuat akun...", alreadyHave:"Sudah punya akun?", getStarted:"Mulai Sekarang",
    explore:"Jelajahi Ekosistem", dashboard:"Dasbor", feed:"Feed", market:"Market", connect:"Connect",
    circle:"Circle", hub:"Hub", chat:"Chat", meet:"Meet", ads:"Iklan", logistics:"Logistik", finance:"Keuangan",
    chooseLanguage:"Pilih bahasa website", globalNetwork:"Jaringan Global",
  },
  "zh-CN": {
    home:"首页", ecosystem:"生态系统", about:"关于", signIn:"登录", signOut:"退出",
    createAccount:"创建账户", welcomeBack:"欢迎回来。", email:"电子邮件地址", password:"密码",
    enterPassword:"输入密码", signingIn:"正在登录...", newTo:"刚加入 BLIN9？",
    createYourAccount:"创建您的账户。", fullName:"姓名", confirmPassword:"确认密码",
    creatingAccount:"正在创建账户...", alreadyHave:"已有账户？", getStarted:"开始使用",
    explore:"探索生态系统", dashboard:"仪表板", feed:"动态", market:"市场", connect:"连接",
    circle:"社区", hub:"协作中心", chat:"聊天", meet:"会议", ads:"广告", logistics:"物流", finance:"财务",
    chooseLanguage:"选择网站语言", globalNetwork:"全球网络",
  },
  ja: {
    home:"ホーム", ecosystem:"エコシステム", about:"概要", signIn:"ログイン", signOut:"ログアウト",
    createAccount:"アカウント作成", welcomeBack:"おかえりなさい。", email:"メールアドレス", password:"パスワード",
    enterPassword:"パスワードを入力", signingIn:"ログイン中...", newTo:"BLIN9 は初めてですか？",
    createYourAccount:"アカウントを作成。", fullName:"氏名", confirmPassword:"パスワード確認",
    creatingAccount:"アカウント作成中...", alreadyHave:"アカウントをお持ちですか？", getStarted:"始める",
    explore:"エコシステムを見る", dashboard:"ダッシュボード", feed:"フィード", market:"マーケット", connect:"つながる",
    circle:"コミュニティ", hub:"ハブ", chat:"チャット", meet:"ミート", ads:"広告", logistics:"物流", finance:"財務",
    chooseLanguage:"ウェブサイトの言語を選択", globalNetwork:"グローバルネットワーク",
  },
  ko: {
    home:"홈", ecosystem:"생태계", about:"소개", signIn:"로그인", signOut:"로그아웃",
    createAccount:"계정 만들기", welcomeBack:"다시 오신 것을 환영합니다.", email:"이메일 주소", password:"비밀번호",
    enterPassword:"비밀번호 입력", signingIn:"로그인 중...", newTo:"BLIN9이 처음이신가요?",
    createYourAccount:"계정을 만드세요.", fullName:"이름", confirmPassword:"비밀번호 확인",
    creatingAccount:"계정 생성 중...", alreadyHave:"이미 계정이 있나요?", getStarted:"시작하기",
    explore:"생태계 둘러보기", dashboard:"대시보드", feed:"피드", market:"마켓", connect:"연결",
    circle:"커뮤니티", hub:"허브", chat:"채팅", meet:"미팅", ads:"광고", logistics:"물류", finance:"재무",
    chooseLanguage:"웹사이트 언어 선택", globalNetwork:"글로벌 네트워크",
  },
  es: {
    home:"Inicio", ecosystem:"Ecosistema", about:"Acerca de", signIn:"Iniciar sesión", signOut:"Cerrar sesión",
    createAccount:"Crear cuenta", welcomeBack:"Te damos la bienvenida.", email:"Correo electrónico", password:"Contraseña",
    enterPassword:"Introduce tu contraseña", signingIn:"Iniciando sesión...", newTo:"¿Nuevo en BLIN9?",
    createYourAccount:"Crea tu cuenta.", fullName:"Nombre completo", confirmPassword:"Confirmar contraseña",
    creatingAccount:"Creando cuenta...", alreadyHave:"¿Ya tienes una cuenta?", getStarted:"Comenzar",
    explore:"Explorar ecosistema", dashboard:"Panel", feed:"Feed", market:"Mercado", connect:"Conectar",
    circle:"Comunidad", hub:"Centro", chat:"Chat", meet:"Reunión", ads:"Anuncios", logistics:"Logística", finance:"Finanzas",
    chooseLanguage:"Elegir idioma del sitio", globalNetwork:"Red global",
  },
  fr: {
    home:"Accueil", ecosystem:"Écosystème", about:"À propos", signIn:"Se connecter", signOut:"Déconnexion",
    createAccount:"Créer un compte", welcomeBack:"Bon retour.", email:"Adresse e-mail", password:"Mot de passe",
    enterPassword:"Saisissez votre mot de passe", signingIn:"Connexion...", newTo:"Nouveau sur BLIN9 ?",
    createYourAccount:"Créez votre compte.", fullName:"Nom complet", confirmPassword:"Confirmer le mot de passe",
    creatingAccount:"Création du compte...", alreadyHave:"Vous avez déjà un compte ?", getStarted:"Commencer",
    explore:"Explorer l’écosystème", dashboard:"Tableau de bord", feed:"Fil", market:"Marché", connect:"Réseau",
    circle:"Communauté", hub:"Espace", chat:"Discussion", meet:"Réunion", ads:"Publicités", logistics:"Logistique", finance:"Finance",
    chooseLanguage:"Choisir la langue du site", globalNetwork:"Réseau mondial",
  },
  ar: {
    home:"الرئيسية", ecosystem:"النظام المتكامل", about:"حول", signIn:"تسجيل الدخول", signOut:"تسجيل الخروج",
    createAccount:"إنشاء حساب", welcomeBack:"مرحبًا بعودتك.", email:"البريد الإلكتروني", password:"كلمة المرور",
    enterPassword:"أدخل كلمة المرور", signingIn:"جارٍ تسجيل الدخول...", newTo:"جديد في BLIN9؟",
    createYourAccount:"أنشئ حسابك.", fullName:"الاسم الكامل", confirmPassword:"تأكيد كلمة المرور",
    creatingAccount:"جارٍ إنشاء الحساب...", alreadyHave:"لديك حساب بالفعل؟", getStarted:"ابدأ الآن",
    explore:"استكشف النظام", dashboard:"لوحة التحكم", feed:"الخلاصة", market:"السوق", connect:"التواصل",
    circle:"المجتمع", hub:"المركز", chat:"الدردشة", meet:"الاجتماع", ads:"الإعلانات", logistics:"الخدمات اللوجستية", finance:"المالية",
    chooseLanguage:"اختر لغة الموقع", globalNetwork:"الشبكة العالمية",
  },
  fil: {
    home:"Home", ecosystem:"Ecosystem", about:"Tungkol", signIn:"Mag-sign in", signOut:"Mag-sign out",
    createAccount:"Gumawa ng account", welcomeBack:"Maligayang pagbabalik.", email:"Email address", password:"Password",
    enterPassword:"Ilagay ang password", signingIn:"Nagla-sign in...", newTo:"Bago sa BLIN9?",
    createYourAccount:"Gumawa ng account.", fullName:"Buong pangalan", confirmPassword:"Kumpirmahin ang password",
    creatingAccount:"Ginagawa ang account...", alreadyHave:"May account ka na?", getStarted:"Magsimula",
    explore:"Tuklasin ang ecosystem", dashboard:"Dashboard", feed:"Feed", market:"Pamilihan", connect:"Koneksyon",
    circle:"Komunidad", hub:"Hub", chat:"Chat", meet:"Meet", ads:"Mga ad", logistics:"Logistics", finance:"Pananalapi",
    chooseLanguage:"Pumili ng wika ng website", globalNetwork:"Pandaigdigang network",
  },
  vi: {
    home:"Trang chủ", ecosystem:"Hệ sinh thái", about:"Giới thiệu", signIn:"Đăng nhập", signOut:"Đăng xuất",
    createAccount:"Tạo tài khoản", welcomeBack:"Chào mừng bạn quay lại.", email:"Địa chỉ email", password:"Mật khẩu",
    enterPassword:"Nhập mật khẩu", signingIn:"Đang đăng nhập...", newTo:"Bạn mới sử dụng BLIN9?",
    createYourAccount:"Tạo tài khoản của bạn.", fullName:"Họ và tên", confirmPassword:"Xác nhận mật khẩu",
    creatingAccount:"Đang tạo tài khoản...", alreadyHave:"Bạn đã có tài khoản?", getStarted:"Bắt đầu",
    explore:"Khám phá hệ sinh thái", dashboard:"Bảng điều khiển", feed:"Bảng tin", market:"Thị trường", connect:"Kết nối",
    circle:"Cộng đồng", hub:"Trung tâm", chat:"Trò chuyện", meet:"Cuộc họp", ads:"Quảng cáo", logistics:"Hậu cần", finance:"Tài chính",
    chooseLanguage:"Chọn ngôn ngữ trang web", globalNetwork:"Mạng lưới toàn cầu",
  },
  km: {
    home:"ទំព័រដើម", ecosystem:"ប្រព័ន្ធអេកូឡូស៊ី", about:"អំពី", signIn:"ចូលគណនី", signOut:"ចាកចេញ",
    createAccount:"បង្កើតគណនី", welcomeBack:"សូមស្វាគមន៍ការត្រឡប់មកវិញ។", email:"អាសយដ្ឋានអ៊ីមែល", password:"ពាក្យសម្ងាត់",
    enterPassword:"បញ្ចូលពាក្យសម្ងាត់", signingIn:"កំពុងចូល...", newTo:"ថ្មីចំពោះ BLIN9?",
    createYourAccount:"បង្កើតគណនីរបស់អ្នក។", fullName:"ឈ្មោះពេញ", confirmPassword:"បញ្ជាក់ពាក្យសម្ងាត់",
    creatingAccount:"កំពុងបង្កើតគណនី...", alreadyHave:"មានគណនីរួចហើយ?", getStarted:"ចាប់ផ្តើម",
    explore:"ស្វែងយល់ពីប្រព័ន្ធ", dashboard:"ផ្ទាំងគ្រប់គ្រង", feed:"ព័ត៌មាន", market:"ទីផ្សារ", connect:"តភ្ជាប់",
    circle:"សហគមន៍", hub:"មជ្ឈមណ្ឌល", chat:"ជជែក", meet:"ប្រជុំ", ads:"ការផ្សាយពាណិជ្ជកម្ម", logistics:"ភស្តុភារ", finance:"ហិរញ្ញវត្ថុ",
    chooseLanguage:"ជ្រើសរើសភាសាគេហទំព័រ", globalNetwork:"បណ្តាញសកល",
  },
};

type LanguageContextValue = {
  language: Blin9Language;
  setLanguage: (language: Blin9Language) => void;
  languages: typeof BLIN9_LANGUAGES;
  t: (key: string) => string;
};
const LanguageContext = createContext<LanguageContextValue | null>(null);
const STORAGE_KEY = "blin9-language";
const COOKIE_KEY = "blin9_language";

function isLanguage(value: string): value is Blin9Language {
  return BLIN9_LANGUAGES.some((language) => language.code === value);
}

export function GlobalLanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Blin9Language>("en");
  useEffect(() => {
    let active = true;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      const cookie = document.cookie.split("; ").find((item) => item.startsWith(COOKIE_KEY + "="))?.split("=")[1];
      const preferred = saved || (cookie ? decodeURIComponent(cookie) : "");
      if (preferred && isLanguage(preferred)) setLanguageState(preferred);
    } catch {}
    fetch("/api/preferences/language", { credentials:"same-origin", cache:"no-store" })
      .then(async (response) => response.ok ? response.json() : null)
      .then((data) => {
        if (active && typeof data?.language === "string" && isLanguage(data.language)) {
          setLanguageState(data.language);
          try {
            window.localStorage.setItem(STORAGE_KEY, data.language);
            document.cookie = COOKIE_KEY + "=" + encodeURIComponent(data.language) + "; Path=/; Max-Age=31536000; SameSite=Lax; Secure";
          } catch {}
        }
      }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [language]);
  const setLanguage = useCallback((next: Blin9Language) => {
    setLanguageState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      document.cookie = COOKIE_KEY + "=" + encodeURIComponent(next) + "; Path=/; Max-Age=31536000; SameSite=Lax; Secure";
    } catch {}
    fetch("/api/preferences/language", { method:"PATCH", credentials:"same-origin", headers:{"Content-Type":"application/json"}, body:JSON.stringify({language:next}) }).catch(() => undefined);
  }, []);
  const t = useCallback((key: string) => dictionaries[language][key] || dictionaries.en[key] || key, [language]);
  const value = useMemo(() => ({ language, setLanguage, languages: BLIN9_LANGUAGES, t }), [language, setLanguage, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useGlobalLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useGlobalLanguage must be used inside GlobalLanguageProvider");
  return context;
}

export function GlobalLanguageSwitcher() {
  const { language, setLanguage, languages, t } = useGlobalLanguage();
  return <label className="blin9-language-control" aria-label={t("chooseLanguage")}>
    <span aria-hidden="true">文</span>
    <select value={language} onChange={(event) => setLanguage(event.target.value as Blin9Language)} aria-label={t("chooseLanguage")}>
      {languages.map((item) => <option key={item.code} value={item.code}>{item.flag} {item.native}</option>)}
    </select>
  </label>;
}


export function GlobalLanguageText({ k, fallback }: { k: string; fallback: string }) {
  const { t } = useGlobalLanguage();
  const translated = t(k);
  return <>{translated === k ? fallback : translated}</>;
}
