"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export const BLIN9_LANGUAGES = [
  { code: "en", label: "English", native: "English", flag: "🇬🇧" },
  { code: "id", label: "Bahasa Indonesia", native: "Indonesia", flag: "🇮🇩" },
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


const dashboardLabels: Record<Blin9Language, Record<string, string>> = {
  en: { yourWorkspace:"Your workspace", personalWorkspace:"PERSONAL WORKSPACE", welcomeUpper:"WELCOME BACK", welcomeCopy:"Your connections, company identity, and business conversations — all in one connected ecosystem.", exploreFeed:"Explore Business Feed", askBlin9AI:"Ask BLIN9 AI", oneAccount:"ONE ACCOUNT", connectedOpportunities:"CONNECTED OPPORTUNITIES", yourAccess:"YOUR BLIN9 ACCESS", workspaceShortcuts:"Workspace shortcuts", modulesAccessible:"10 MODULE WORKSPACES · ALL ACCESSIBLE", openModule:"Open module", sessionActive:"SESSION ACTIVE", signedInAs:"Signed in as", accountReady:"Your BLIN9 account is ready.", accountSettings:"Account settings", connectBeyond:"CONNECT BEYOND BOUNDARIES" },
  id: { yourWorkspace:"Ruang kerja Anda", personalWorkspace:"RUANG KERJA PRIBADI", welcomeUpper:"SELAMAT DATANG KEMBALI", welcomeCopy:"Koneksi, identitas perusahaan, dan percakapan bisnis Anda dalam satu ekosistem yang terhubung.", exploreFeed:"Jelajahi Feed Bisnis", askBlin9AI:"Tanya BLIN9 AI", oneAccount:"SATU AKUN", connectedOpportunities:"PELUANG YANG TERHUBUNG", yourAccess:"AKSES BLIN9 ANDA", workspaceShortcuts:"Pintasan ruang kerja", modulesAccessible:"10 MODUL RUANG KERJA · SEMUANYA DAPAT DIAKSES", openModule:"Buka modul", sessionActive:"SESI AKTIF", signedInAs:"Masuk sebagai", accountReady:"Akun BLIN9 Anda siap digunakan.", accountSettings:"Pengaturan akun", connectBeyond:"TERHUBUNG TANPA BATAS" },
  "zh-CN": { yourWorkspace:"您的工作空间", personalWorkspace:"个人工作空间", welcomeUpper:"欢迎回来", welcomeCopy:"您的联系人、企业身份和商务对话，都汇聚于一个互联生态系统。", exploreFeed:"探索商业动态", askBlin9AI:"咨询 BLIN9 AI", oneAccount:"一个账户", connectedOpportunities:"互联商机", yourAccess:"您的 BLIN9 入口", workspaceShortcuts:"工作空间快捷入口", modulesAccessible:"10 个工作模块 · 均可访问", openModule:"打开模块", sessionActive:"会话已激活", signedInAs:"当前登录账户：", accountReady:"您的 BLIN9 账户已准备就绪。", accountSettings:"账户设置", connectBeyond:"连接无界" },
  ja: { yourWorkspace:"ワークスペース", personalWorkspace:"パーソナルワークスペース", welcomeUpper:"おかえりなさい", welcomeCopy:"つながり、企業プロフィール、ビジネスの会話を一つのエコシステムに集約します。", exploreFeed:"ビジネスフィードを見る", askBlin9AI:"BLIN9 AIに相談", oneAccount:"1つのアカウント", connectedOpportunities:"つながるビジネスチャンス", yourAccess:"BLIN9へのアクセス", workspaceShortcuts:"ワークスペースのショートカット", modulesAccessible:"10個のモジュール · すべて利用可能", openModule:"モジュールを開く", sessionActive:"セッション有効", signedInAs:"ログイン中：", accountReady:"BLIN9アカウントを利用できます。", accountSettings:"アカウント設定", connectBeyond:"境界を越えてつながる" },
  ko: { yourWorkspace:"내 작업 공간", personalWorkspace:"개인 작업 공간", welcomeUpper:"다시 오신 것을 환영합니다", welcomeCopy:"연결, 회사 프로필 및 비즈니스 대화를 하나의 연결된 생태계에서 관리하세요.", exploreFeed:"비즈니스 피드 둘러보기", askBlin9AI:"BLIN9 AI에 문의", oneAccount:"하나의 계정", connectedOpportunities:"연결된 비즈니스 기회", yourAccess:"BLIN9 이용", workspaceShortcuts:"작업 공간 바로가기", modulesAccessible:"10개 모듈 작업 공간 · 모두 이용 가능", openModule:"모듈 열기", sessionActive:"세션 활성", signedInAs:"로그인 계정:", accountReady:"BLIN9 계정을 사용할 수 있습니다.", accountSettings:"계정 설정", connectBeyond:"경계를 넘어 연결" },
  es: { yourWorkspace:"Tu espacio de trabajo", personalWorkspace:"ESPACIO PERSONAL", welcomeUpper:"TE DAMOS LA BIENVENIDA", welcomeCopy:"Tus conexiones, identidad empresarial y conversaciones comerciales en un ecosistema conectado.", exploreFeed:"Explorar el feed empresarial", askBlin9AI:"Preguntar a BLIN9 AI", oneAccount:"UNA CUENTA", connectedOpportunities:"OPORTUNIDADES CONECTADAS", yourAccess:"TU ACCESO A BLIN9", workspaceShortcuts:"Accesos directos", modulesAccessible:"10 MÓDULOS · TODOS DISPONIBLES", openModule:"Abrir módulo", sessionActive:"SESIÓN ACTIVA", signedInAs:"Sesión iniciada como", accountReady:"Tu cuenta BLIN9 está lista.", accountSettings:"Configuración de cuenta", connectBeyond:"CONECTA SIN FRONTERAS" },
  fr: { yourWorkspace:"Votre espace de travail", personalWorkspace:"ESPACE PERSONNEL", welcomeUpper:"BON RETOUR", welcomeCopy:"Vos relations, votre identité d’entreprise et vos échanges professionnels dans un écosystème connecté.", exploreFeed:"Explorer le fil professionnel", askBlin9AI:"Demander à BLIN9 AI", oneAccount:"UN COMPTE", connectedOpportunities:"DES OPPORTUNITÉS CONNECTÉES", yourAccess:"VOTRE ACCÈS BLIN9", workspaceShortcuts:"Raccourcis de l’espace", modulesAccessible:"10 MODULES · TOUS ACCESSIBLES", openModule:"Ouvrir le module", sessionActive:"SESSION ACTIVE", signedInAs:"Connecté en tant que", accountReady:"Votre compte BLIN9 est prêt.", accountSettings:"Paramètres du compte", connectBeyond:"CONNECTER SANS FRONTIÈRES" },
  ar: { yourWorkspace:"مساحة العمل", personalWorkspace:"مساحة العمل الشخصية", welcomeUpper:"مرحبًا بعودتك", welcomeCopy:"جهات اتصالك وهوية شركتك ومحادثاتك التجارية ضمن منظومة واحدة مترابطة.", exploreFeed:"استكشف موجز الأعمال", askBlin9AI:"اسأل BLIN9 AI", oneAccount:"حساب واحد", connectedOpportunities:"فرص مترابطة", yourAccess:"بوابة BLIN9 الخاصة بك", workspaceShortcuts:"اختصارات مساحة العمل", modulesAccessible:"10 وحدات عمل · جميعها متاحة", openModule:"فتح الوحدة", sessionActive:"الجلسة نشطة", signedInAs:"تم تسجيل الدخول باسم", accountReady:"حساب BLIN9 الخاص بك جاهز.", accountSettings:"إعدادات الحساب", connectBeyond:"تواصل بلا حدود" },
  fil: { yourWorkspace:"Iyong workspace", personalWorkspace:"PERSONAL WORKSPACE", welcomeUpper:"MALIGAYANG PAGBABALIK", welcomeCopy:"Ang iyong mga koneksyon, pagkakakilanlan ng kumpanya, at mga usapang pangnegosyo sa iisang konektadong ecosystem.", exploreFeed:"Tuklasin ang Business Feed", askBlin9AI:"Magtanong sa BLIN9 AI", oneAccount:"ISANG ACCOUNT", connectedOpportunities:"MAGKAKONEKTANG OPORTUNIDAD", yourAccess:"IYONG BLIN9 ACCESS", workspaceShortcuts:"Mga shortcut sa workspace", modulesAccessible:"10 MODULE · LAHAT AY MAA-ACCESS", openModule:"Buksan ang module", sessionActive:"AKTIBONG SESSION", signedInAs:"Naka-sign in bilang", accountReady:"Handa na ang iyong BLIN9 account.", accountSettings:"Mga setting ng account", connectBeyond:"KUMONEKTA NANG WALANG HANGGANAN" },
  vi: { yourWorkspace:"Không gian làm việc", personalWorkspace:"KHÔNG GIAN CÁ NHÂN", welcomeUpper:"CHÀO MỪNG BẠN TRỞ LẠI", welcomeCopy:"Kết nối, danh tính doanh nghiệp và các cuộc trò chuyện kinh doanh của bạn trong một hệ sinh thái liên kết.", exploreFeed:"Khám phá bảng tin doanh nghiệp", askBlin9AI:"Hỏi BLIN9 AI", oneAccount:"MỘT TÀI KHOẢN", connectedOpportunities:"CƠ HỘI ĐƯỢC KẾT NỐI", yourAccess:"TRUY CẬP BLIN9", workspaceShortcuts:"Lối tắt không gian làm việc", modulesAccessible:"10 MÔ-ĐUN · TẤT CẢ ĐỀU CÓ THỂ TRUY CẬP", openModule:"Mở mô-đun", sessionActive:"PHIÊN ĐANG HOẠT ĐỘNG", signedInAs:"Đã đăng nhập với tên", accountReady:"Tài khoản BLIN9 của bạn đã sẵn sàng.", accountSettings:"Cài đặt tài khoản", connectBeyond:"KẾT NỐI VƯỢT MỌI RANH GIỚI" },
  km: { yourWorkspace:"កន្លែងធ្វើការរបស់អ្នក", personalWorkspace:"កន្លែងធ្វើការផ្ទាល់ខ្លួន", welcomeUpper:"សូមស្វាគមន៍ការត្រឡប់មកវិញ", welcomeCopy:"ទំនាក់ទំនង អត្តសញ្ញាណក្រុមហ៊ុន និងការសន្ទនាអាជីវកម្មរបស់អ្នកនៅក្នុងប្រព័ន្ធតែមួយ។", exploreFeed:"ស្វែងរកព័ត៌មានអាជីវកម្ម", askBlin9AI:"សួរ BLIN9 AI", oneAccount:"គណនីតែមួយ", connectedOpportunities:"ឱកាសដែលតភ្ជាប់គ្នា", yourAccess:"ការចូលប្រើ BLIN9", workspaceShortcuts:"ផ្លូវកាត់កន្លែងធ្វើការ", modulesAccessible:"ម៉ូឌុល ១០ · អាចប្រើបានទាំងអស់", openModule:"បើកម៉ូឌុល", sessionActive:"សម័យកំពុងដំណើរការ", signedInAs:"បានចូលជា", accountReady:"គណនី BLIN9 របស់អ្នករួចរាល់។", accountSettings:"ការកំណត់គណនី", connectBeyond:"តភ្ជាប់ដោយគ្មានព្រំដែន" },
};


const marketLabels: Record<Blin9Language, Record<string, string>> = {
  en: { market_products:"Products", market_following:"Following", market_rfqs:"Open RFQs", market_my_rfqs:"My RFQs", market_my_quotes:"My Quotations", market_my_products:"My Listings", market_my_orders:"Buyer Orders", market_supplier_orders:"Supplier Orders", market_orders:"All Orders", market_samples:"Sample Requests", marketplace:"Marketplace" },
  id: { market_products:"Produk", market_following:"Diikuti", market_rfqs:"Permintaan Penawaran", market_my_rfqs:"RFQ Saya", market_my_quotes:"Penawaran Saya", market_my_products:"Daftar Produk Saya", market_my_orders:"Pesanan Pembeli", market_supplier_orders:"Pesanan Pemasok", market_orders:"Semua Pesanan", market_samples:"Permintaan Sampel", marketplace:"Pasar" },
  "zh-CN": { market_products:"产品", market_following:"已关注", market_rfqs:"公开询价", market_my_rfqs:"我的询价", market_my_quotes:"我的报价", market_my_products:"我的商品", market_my_orders:"买家订单", market_supplier_orders:"供应商订单", market_orders:"所有订单", market_samples:"样品申请", marketplace:"市场" },
  ja: { market_products:"商品", market_following:"フォロー中", market_rfqs:"公開見積依頼", market_my_rfqs:"自分の見積依頼", market_my_quotes:"自分の見積", market_my_products:"自分の商品", market_my_orders:"購入者注文", market_supplier_orders:"サプライヤー注文", market_orders:"すべての注文", market_samples:"サンプル依頼", marketplace:"マーケットプレイス" },
  ko: { market_products:"제품", market_following:"팔로잉", market_rfqs:"공개 견적 요청", market_my_rfqs:"내 견적 요청", market_my_quotes:"내 견적", market_my_products:"내 상품", market_my_orders:"구매자 주문", market_supplier_orders:"공급업체 주문", market_orders:"전체 주문", market_samples:"샘플 요청", marketplace:"마켓플레이스" },
  es: { market_products:"Productos", market_following:"Siguiendo", market_rfqs:"Solicitudes abiertas", market_my_rfqs:"Mis solicitudes", market_my_quotes:"Mis cotizaciones", market_my_products:"Mis publicaciones", market_my_orders:"Pedidos de compradores", market_supplier_orders:"Pedidos de proveedores", market_orders:"Todos los pedidos", market_samples:"Solicitudes de muestras", marketplace:"Mercado" },
  fr: { market_products:"Produits", market_following:"Abonnements", market_rfqs:"Demandes ouvertes", market_my_rfqs:"Mes demandes", market_my_quotes:"Mes devis", market_my_products:"Mes annonces", market_my_orders:"Commandes acheteurs", market_supplier_orders:"Commandes fournisseurs", market_orders:"Toutes les commandes", market_samples:"Demandes d’échantillons", marketplace:"Place de marché" },
  ar: { market_products:"المنتجات", market_following:"المتابَعون", market_rfqs:"طلبات عروض الأسعار المفتوحة", market_my_rfqs:"طلباتي", market_my_quotes:"عروضي", market_my_products:"قوائمي", market_my_orders:"طلبات المشترين", market_supplier_orders:"طلبات الموردين", market_orders:"كل الطلبات", market_samples:"طلبات العينات", marketplace:"السوق" },
  fil: { market_products:"Mga Produkto", market_following:"Sinusubaybayan", market_rfqs:"Bukas na RFQ", market_my_rfqs:"Aking RFQ", market_my_quotes:"Aking mga Quote", market_my_products:"Aking mga Listing", market_my_orders:"Order ng Buyer", market_supplier_orders:"Order ng Supplier", market_orders:"Lahat ng Order", market_samples:"Mga Kahilingan ng Sample", marketplace:"Pamilihan" },
  vi: { market_products:"Sản phẩm", market_following:"Đang theo dõi", market_rfqs:"Yêu cầu báo giá mở", market_my_rfqs:"Yêu cầu của tôi", market_my_quotes:"Báo giá của tôi", market_my_products:"Danh sách của tôi", market_my_orders:"Đơn của người mua", market_supplier_orders:"Đơn của nhà cung cấp", market_orders:"Tất cả đơn hàng", market_samples:"Yêu cầu mẫu", marketplace:"Chợ thương mại" },
  km: { market_products:"ផលិតផល", market_following:"កំពុងតាមដាន", market_rfqs:"សំណើសម្រង់តម្លៃបើកចំហ", market_my_rfqs:"សំណើរបស់ខ្ញុំ", market_my_quotes:"សម្រង់តម្លៃរបស់ខ្ញុំ", market_my_products:"បញ្ជីផលិតផលរបស់ខ្ញុំ", market_my_orders:"ការបញ្ជាទិញរបស់អ្នកទិញ", market_supplier_orders:"ការបញ្ជាទិញរបស់អ្នកផ្គត់ផ្គង់", market_orders:"ការបញ្ជាទិញទាំងអស់", market_samples:"សំណើគំរូ", marketplace:"ទីផ្សារ" },
};


const feedLabels: Record<Blin9Language, Record<string, string>> = {
  en:{feed_follow:"Follow",feed_following:"Following",feed_public:"Public",feed_private:"Private",feed_publish:"Publish post",feed_write:"What's happening in your business?"},
  id:{feed_follow:"Ikuti",feed_following:"Mengikuti",feed_public:"Publik",feed_private:"Pribadi",feed_publish:"Terbitkan postingan",feed_write:"Apa kabar bisnis Anda?"},
  "zh-CN":{feed_follow:"关注",feed_following:"已关注",feed_public:"公开",feed_private:"私密",feed_publish:"发布动态",feed_write:"您的业务有什么新动态？"},
  ja:{feed_follow:"フォロー",feed_following:"フォロー中",feed_public:"公開",feed_private:"非公開",feed_publish:"投稿する",feed_write:"ビジネスの最新情報を共有しましょう"},
  ko:{feed_follow:"팔로우",feed_following:"팔로잉",feed_public:"공개",feed_private:"비공개",feed_publish:"게시물 게시",feed_write:"비즈니스의 새로운 소식을 공유하세요"},
  es:{feed_follow:"Seguir",feed_following:"Siguiendo",feed_public:"Público",feed_private:"Privado",feed_publish:"Publicar",feed_write:"¿Qué novedades hay en tu negocio?"},
  fr:{feed_follow:"Suivre",feed_following:"Abonné",feed_public:"Public",feed_private:"Privé",feed_publish:"Publier",feed_write:"Quoi de neuf dans votre entreprise ?"},
  ar:{feed_follow:"متابعة",feed_following:"تتم المتابعة",feed_public:"عام",feed_private:"خاص",feed_publish:"نشر المنشور",feed_write:"ما الجديد في عملك؟"},
  fil:{feed_follow:"Sundan",feed_following:"Sinusundan",feed_public:"Pampubliko",feed_private:"Pribado",feed_publish:"I-publish ang post",feed_write:"Ano ang bago sa iyong negosyo?"},
  vi:{feed_follow:"Theo dõi",feed_following:"Đang theo dõi",feed_public:"Công khai",feed_private:"Riêng tư",feed_publish:"Đăng bài",feed_write:"Doanh nghiệp của bạn có tin gì mới?"},
  km:{feed_follow:"តាមដាន",feed_following:"កំពុងតាមដាន",feed_public:"សាធារណៈ",feed_private:"ឯកជន",feed_publish:"បង្ហោះ",feed_write:"តើមានអ្វីថ្មីអំពីអាជីវកម្មរបស់អ្នក?"},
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
    let localPreference: Blin9Language = "en";

    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      const cookie = document.cookie
        .split("; ")
        .find((item) => item.startsWith(COOKIE_KEY + "="))
        ?.split("=")[1];
      const preferred = saved || (cookie ? decodeURIComponent(cookie) : "");
      if (preferred && isLanguage(preferred)) {
        localPreference = preferred;
        setLanguageState(preferred);
      }
    } catch {
      // The account preference endpoint remains the source of truth when available.
    }

    fetch("/api/preferences/language", {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (response) => (response.ok ? response.json() : null))
      .then(async (data) => {
        if (!active || !data) return;

        if (typeof data.language === "string" && isLanguage(data.language)) {
          // A saved account preference takes priority over this browser's fallback.
          setLanguageState(data.language);
          try {
            window.localStorage.setItem(STORAGE_KEY, data.language);
            document.cookie = COOKIE_KEY + "=" + encodeURIComponent(data.language) + "; Path=/; Max-Age=31536000; SameSite=Lax; Secure";
          } catch {}
          return;
        }

        // First authenticated visit: migrate the browser's existing choice to the account.
        if (data.language === null) {
          const saveResponse = await fetch("/api/preferences/language", {
            method: "PATCH",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ language: localPreference }),
          });
          if (active && saveResponse.ok) {
            setLanguageState(localPreference);
          }
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [language]);
  const setLanguage = useCallback((next: Blin9Language) => {
    // Apply immediately, then persist to the signed-in account in the background.
    setLanguageState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      document.cookie = COOKIE_KEY + "=" + encodeURIComponent(next) + "; Path=/; Max-Age=31536000; SameSite=Lax; Secure";
    } catch {}

    void fetch("/api/preferences/language", {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language: next }),
    }).then((response) => {
      if (!response.ok && response.status !== 401) {
        console.error("BLIN9 could not save the account language preference.");
      }
    }).catch(() => {
      // Keep the browser preference as a fallback when the network is unavailable.
    });
  }, []);
  const t = useCallback((key: string) => dashboardLabels[language][key] || feedLabels[language][key] || marketLabels[language][key] || dictionaries[language][key] || dashboardLabels.en[key] || feedLabels.en[key] || marketLabels.en[key] || dictionaries.en[key] || key, [language]);
  const value = useMemo(() => ({ language, setLanguage, languages: BLIN9_LANGUAGES, t }), [language, setLanguage, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useGlobalLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useGlobalLanguage must be used inside GlobalLanguageProvider");
  return context;
}

export function GlobalLanguageSwitcher({ placement = "global" }: { placement?: "global" | "inline" }) {
  const { language, setLanguage, languages, t } = useGlobalLanguage();
  const [open, setOpen] = useState(false);
  const controlRef = useRef<HTMLDivElement>(null);
  const current = languages.find((item) => item.code === language) || languages[1];

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !controlRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div
      ref={controlRef}
      className="blin9-language-control"
      data-placement={placement}
      style={{
        position: placement === "inline" ? "relative" : "fixed",
        top: placement === "inline" ? "auto" : undefined,
        right: placement === "inline" ? "auto" : undefined,
        zIndex: 1100,
        display: "block",
        minHeight: 0,
        padding: 0,
        border: 0,
        borderRadius: 12,
        background: "transparent",
        boxShadow: "none",
        backdropFilter: "none",
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={t("chooseLanguage")}
        aria-expanded={open}
        aria-haspopup="menu"
        style={{
          minHeight: 40,
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          padding: "0 12px",
          border: "1px solid rgba(120,169,240,.34)",
          borderRadius: 11,
          background: "rgba(7,15,29,.96)",
          color: "#eaf2ff",
          boxShadow: "0 8px 28px rgba(0,0,0,.24)",
          fontSize: 12,
          fontWeight: 700,
        }}
      >
        <span aria-hidden="true" style={{ fontSize: 18 }}>{current.flag}</span>
        <span>{current.code.toUpperCase()}</span>
        <span aria-hidden="true" style={{ color: "#8ebaff" }}>▾</span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t("chooseLanguage")}
          style={{
            position: "absolute",
            top: "calc(100% + 8px)",
            right: 0,
            width: "min(248px, calc(100vw - 20px))",
            maxHeight: "min(70vh, 420px)",
            overflowY: "auto",
            padding: 7,
            border: "1px solid rgba(120,169,240,.28)",
            borderRadius: 14,
            background: "rgba(8,16,30,.98)",
            boxShadow: "0 18px 48px rgba(0,0,0,.42)",
          }}
        >
          {languages.map((item) => (
            <button
              key={item.code}
              type="button"
              role="menuitemradio"
              aria-checked={language === item.code}
              onClick={() => {
                setLanguage(item.code);
                setOpen(false);
              }}
              style={{
                width: "100%",
                minHeight: 38,
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "7px 9px",
                border: language === item.code ? "1px solid rgba(88,151,245,.42)" : "1px solid transparent",
                borderRadius: 9,
                background: language === item.code ? "rgba(58,123,225,.16)" : "transparent",
                color: "#eaf2ff",
                textAlign: "left",
                fontSize: 12,
              }}
            >
              <span aria-hidden="true" style={{ fontSize: 18, width: 24, textAlign: "center" }}>{item.flag}</span>
              <span style={{ flex: 1, minWidth: 0 }}>{item.native}</span>
              {language === item.code && <span aria-hidden="true" style={{ color: "#8ebaff" }}>✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}


export function GlobalLanguageText({ k, fallback }: { k: string; fallback: string }) {
  const { t } = useGlobalLanguage();
  const translated = t(k);
  return <>{translated === k ? fallback : translated}</>;
}
