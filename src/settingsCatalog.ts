import type {AppLanguage} from './i18n';

export const SETTINGS_PAGES=['security','cloud','backup','display','import','account','about'] as const;
export type SettingsPage=typeof SETTINGS_PAGES[number];
// Category names in the languages supported by the application.
const names:Record<AppLanguage,string>={
  de:'Sicherheit und Datenschutz|Cloud und Synchronisierung|Sicherung und Wiederherstellung|Darstellung und Bedienung|Import und Export|Konto und Ultra|Über Parola und Hilfe',
  en:'Security and privacy|Cloud and synchronization|Backup and recovery|Appearance and accessibility|Import and export|Account and Ultra|About Parola and help',
  'zh-Hans':'安全与隐私|云端与同步|备份与恢复|外观与操作|导入与导出|账户与 Ultra|关于 Parola 和帮助',
  hi:'सुरक्षा और गोपनीयता|क्लाउड और सिंक|बैकअप और पुनर्प्राप्ति|रूप और संचालन|आयात और निर्यात|खाता और Ultra|Parola के बारे में और सहायता',
  es:'Seguridad y privacidad|Nube y sincronización|Copia y recuperación|Aspecto y accesibilidad|Importar y exportar|Cuenta y Ultra|Acerca de Parola y ayuda',
  ar:'الأمان والخصوصية|السحابة والمزامنة|النسخ والاستعادة|المظهر والاستخدام|الاستيراد والتصدير|الحساب و Ultra|حول Parola والمساعدة',
  fr:'Sécurité et confidentialité|Cloud et synchronisation|Sauvegarde et restauration|Apparence et utilisation|Importation et exportation|Compte et Ultra|À propos de Parola et aide',
  bn:'নিরাপত্তা ও গোপনীয়তা|ক্লাউড ও সিঙ্ক|ব্যাকআপ ও পুনরুদ্ধার|চেহারা ও ব্যবহার|আমদানি ও রপ্তানি|অ্যাকাউন্ট ও Ultra|Parola সম্পর্কে ও সহায়তা',
  pt:'Segurança e privacidade|Nuvem e sincronização|Backup e recuperação|Aparência e uso|Importação e exportação|Conta e Ultra|Sobre Parola e ajuda',
  id:'Keamanan dan privasi|Cloud dan sinkronisasi|Cadangan dan pemulihan|Tampilan dan penggunaan|Impor dan ekspor|Akun dan Ultra|Tentang Parola dan bantuan',
  ur:'سیکیورٹی اور رازداری|کلاؤڈ اور ہم وقت سازی|بیک اپ اور بحالی|ظاہری شکل اور استعمال|درآمد اور برآمد|اکاؤنٹ اور Ultra|Parola کے بارے میں اور مدد',
  ru:'Безопасность и конфиденциальность|Облако и синхронизация|Резервное копирование и восстановление|Внешний вид и управление|Импорт и экспорт|Аккаунт и Ultra|О Parola и помощь',
  ja:'セキュリティとプライバシー|クラウドと同期|バックアップと復元|表示と操作|インポートとエクスポート|アカウントと Ultra|Parola についてとヘルプ',
  vi:'Bảo mật và riêng tư|Đám mây và đồng bộ|Sao lưu và khôi phục|Giao diện và thao tác|Nhập và xuất|Tài khoản và Ultra|Giới thiệu Parola và trợ giúp',
  sw:'Usalama na faragha|Wingu na usawazishaji|Nakala na urejeshaji|Mwonekano na matumizi|Ingiza na hamisha|Akaunti na Ultra|Kuhusu Parola na msaada',
  tr:'Güvenlik ve gizlilik|Bulut ve eşitleme|Yedekleme ve kurtarma|Görünüm ve kullanım|İçe ve dışa aktarma|Hesap ve Ultra|Parola hakkında ve yardım',
  ta:'பாதுகாப்பு மற்றும் தனியுரிமை|மேகம் மற்றும் ஒத்திசைவு|காப்புப்பிரதி மற்றும் மீட்பு|தோற்றம் மற்றும் பயன்பாடு|இறக்குமதி மற்றும் ஏற்றுமதி|கணக்கு மற்றும் Ultra|Parola பற்றி மற்றும் உதவி',
  ko:'보안 및 개인정보|클라우드 및 동기화|백업 및 복구|화면 및 사용법|가져오기 및 내보내기|계정 및 Ultra|Parola 정보 및 도움말',
  fa:'امنیت و حریم خصوصی|ابر و همگام‌سازی|پشتیبان‌گیری و بازیابی|ظاهر و کاربری|درون‌ریزی و برون‌ریزی|حساب و Ultra|درباره Parola و راهنما',
  th:'ความปลอดภัยและความเป็นส่วนตัว|คลาวด์และการซิงค์|สำรองและกู้คืน|รูปลักษณ์และการใช้งาน|นำเข้าและส่งออก|บัญชีและ Ultra|เกี่ยวกับ Parola และความช่วยเหลือ'
};
export const pageName=(page:SettingsPage,lang:AppLanguage)=>names[lang].split('|')[SETTINGS_PAGES.indexOf(page)];
export type SettingId='unlock'|'master'|'privacy'|'cloud'|'incremental'|'backup'|'storage'|'archive'|'import'|'export'|'display'|'language'|'account'|'ultra'|'about'|'autofill'|'sharing';
export const SETTINGS_ITEMS:{id:SettingId;page:SettingsPage;de:string;en:string;aliases:string}[]=[
  {id:'unlock',page:'security',de:'Entsperrung und automatische Sperre',en:'Unlock and automatic lock',aliases:'fingerabdruck biometrie fingerprint biometric pin timeout sperrzeit'},
  {id:'master',page:'security',de:'Master-Passwort ändern',en:'Change master password',aliases:'passwort schlüssel rotation encryption verschlüsselung'},
  {id:'privacy',page:'security',de:'Datenschutz und Zwischenablage',en:'Privacy and clipboard',aliases:'screenshot bildschirm kopieren clipboard'},
  {id:'autofill',page:'security',de:'Automatisches Ausfüllen',en:'Autofill',aliases:'autofill android capture'},
  {id:'cloud',page:'cloud',de:'Cloud-Sicherung und Automatik',en:'Cloud backup and automation',aliases:'firebase google sync synchronisierung wlan wifi backup upload limit'},
  {id:'incremental',page:'cloud',de:'Inkrementelle Synchronisierung und Konflikte',en:'Incremental sync and conflicts',aliases:'einzelsynchronisierung merge migration rotation geräte'},
  {id:'backup',page:'backup',de:'Lokale Sicherungen und Historie',en:'Local backups and history',aliases:'backup snapshot wiederherstellung recovery'},
  {id:'storage',page:'backup',de:'Speicherstatus',en:'Storage status',aliases:'speicherplatz storage'},
  {id:'archive',page:'backup',de:'Archiv und Papierkorb',en:'Archive and trash',aliases:'löschen wiederherstellen deleted'},
  {id:'import',page:'import',de:'Passwörter importieren',en:'Import passwords',aliases:'csv xlsx passwords safe keepass bitwarden'},
  {id:'export',page:'import',de:'Verschlüsselter Export',en:'Encrypted export',aliases:'parola backup sichern datei drive onedrive'},
  {id:'display',page:'display',de:'Darstellung und Bedienung',en:'Appearance and interface',aliases:'design hell dunkel light dark theme schrift contrast'},
  {id:'language',page:'display',de:'Sprache',en:'Language',aliases:'language deutsch english'},
  {id:'account',page:'account',de:'Konto anmelden und verwalten',en:'Sign in and manage account',aliases:'login google email löschen delete'},
  {id:'ultra',page:'account',de:'Parola Ultra und Lizenz',en:'Parola Ultra and license',aliases:'premium kauf billing gift'},
  {id:'about',page:'about',de:'Über Parola und Hilfe',en:'About Parola and help',aliases:'version update ota support datenschutz lizenz'}
];
// Search terms follow the item order above and remain on the device.
const localizedTerms:Partial<Record<AppLanguage,string>>={
  'zh-Hans':'解锁 指纹 生物识别|主密码 更改密码|隐私 剪贴板|自动填充|云 备份 同步|增量同步 冲突|本地备份 历史|存储空间|归档 回收站|导入 密码|导出 加密|外观 主题 字体|语言|账户 登录|会员 许可证|版本 更新 帮助',
  hi:'अनलॉक फिंगरप्रिंट|मास्टर पासवर्ड बदलें|गोपनीयता क्लिपबोर्ड|ऑटोफिल|क्लाउड बैकअप सिंक|वृद्धिशील सिंक विरोध|स्थानीय बैकअप इतिहास|भंडारण|अभिलेख कचरा|पासवर्ड आयात|एन्क्रिप्ट निर्यात|रूप थीम फ़ॉन्ट|भाषा|खाता लॉगिन|अल्ट्रा लाइसेंस|संस्करण अपडेट सहायता',
  es:'desbloqueo huella biometría|cambiar contraseña maestra|privacidad portapapeles|autocompletar|nube copia sincronización|sincronización incremental conflictos|copias locales historial|almacenamiento|archivo papelera|importar contraseñas|exportar cifrado|apariencia tema letra|idioma lenguaje|cuenta iniciar sesión|ultra licencia|versión actualización ayuda',
  ar:'فتح القفل بصمة|تغيير كلمة المرور الرئيسية|الخصوصية الحافظة|ملء تلقائي|سحابة نسخ مزامنة|مزامنة تزايدية تعارض|نسخ محلية سجل|التخزين|أرشيف سلة المهملات|استيراد كلمات المرور|تصدير تشفير|المظهر سمة خط|اللغة|حساب تسجيل الدخول|ترخيص ألترا|إصدار تحديث مساعدة',
  fr:'déverrouillage empreinte biométrie|changer mot de passe maître|confidentialité presse-papiers|remplissage automatique|nuage sauvegarde synchronisation|synchronisation incrémentale conflits|sauvegardes locales historique|stockage|archive corbeille|importer mots de passe|exporter chiffré|apparence thème police|langue|compte connexion|ultra licence|version mise à jour aide',
  bn:'আনলক আঙুলের ছাপ|মাস্টার পাসওয়ার্ড পরিবর্তন|গোপনীয়তা ক্লিপবোর্ড|স্বয়ংক্রিয় পূরণ|ক্লাউড ব্যাকআপ সিঙ্ক|ক্রমবর্ধমান সিঙ্ক দ্বন্দ্ব|স্থানীয় ব্যাকআপ ইতিহাস|স্টোরেজ|আর্কাইভ ট্র্যাশ|পাসওয়ার্ড আমদানি|এনক্রিপ্ট রপ্তানি|চেহারা থিম ফন্ট|ভাষা|অ্যাকাউন্ট লগইন|আল্ট্রা লাইসেন্স|সংস্করণ আপডেট সহায়তা',
  pt:'desbloqueio digital biometria|alterar senha mestra|privacidade área de transferência|preenchimento automático|nuvem backup sincronização|sincronização incremental conflitos|backups locais histórico|armazenamento|arquivo lixeira|importar senhas|exportar criptografado|aparência tema fonte|idioma língua|conta entrar|ultra licença|versão atualização ajuda',
  id:'buka kunci sidik jari biometrik|ubah kata sandi utama|privasi papan klip|isi otomatis|awan cadangan sinkronisasi|sinkronisasi inkremental konflik|cadangan lokal riwayat|penyimpanan|arsip sampah|impor sandi|ekspor terenkripsi|tampilan tema font|bahasa|akun masuk|ultra lisensi|versi pembaruan bantuan',
  ur:'لاک فنگر پرنٹ|ماسٹر پاس ورڈ تبدیل|رازداری کلپ بورڈ|خودکار بھرنا|کلاؤڈ بیک اپ ہم وقت|افزائشی ہم وقت تضاد|مقامی بیک اپ تاریخ|ذخیرہ|آرکائیو کوڑا|پاس ورڈ درآمد|خفیہ برآمد|ظاہری شکل تھیم فونٹ|زبان|اکاؤنٹ لاگ ان|الٹرا لائسنس|ورژن اپ ڈیٹ مدد',
  ru:'разблокировка отпечаток биометрия|сменить мастер пароль|конфиденциальность буфер|автозаполнение|облако резерв синхронизация|инкрементальная синхронизация конфликт|локальные копии история|хранилище|архив корзина|импорт паролей|экспорт шифрование|вид тема шрифт|язык|аккаунт вход|ультра лицензия|версия обновление помощь',
  ja:'ロック解除 指紋 生体認証|マスターパスワード変更|プライバシー クリップボード|自動入力|クラウド バックアップ 同期|差分同期 競合|ローカル バックアップ 履歴|ストレージ|アーカイブ ゴミ箱|パスワード インポート|暗号化 エクスポート|表示 テーマ フォント|言語|アカウント ログイン|ウルトラ ライセンス|バージョン 更新 ヘルプ',
  vi:'mở khóa vân tay sinh trắc|đổi mật khẩu chính|riêng tư bộ nhớ tạm|tự động điền|đám mây sao lưu đồng bộ|đồng bộ gia tăng xung đột|sao lưu cục bộ lịch sử|lưu trữ|lưu trữ thùng rác|nhập mật khẩu|xuất mã hóa|giao diện chủ đề phông|ngôn ngữ|tài khoản đăng nhập|ultra giấy phép|phiên bản cập nhật trợ giúp',
  sw:'fungua alama ya kidole|badili nenosiri kuu|faragha ubao wa kunakili|jaza kiotomatiki|wingu nakala usawazishaji|usawazishaji migogoro|nakala za ndani historia|hifadhi|hifadhi tupio|ingiza nywila|hamisha fiche|mwonekano mada fonti|lugha|akaunti kuingia|ultra leseni|toleo sasisho msaada',
  tr:'kilit aç parmak izi biyometri|ana parolayı değiştir|gizlilik pano|otomatik doldurma|bulut yedek eşitleme|artımlı eşitleme çakışma|yerel yedek geçmiş|depolama|arşiv çöp|parola içe aktar|şifreli dışa aktar|görünüm tema yazı tipi|dil|hesap giriş|ultra lisans|sürüm güncelleme yardım',
  ta:'திறத்தல் கைரேகை|முதன்மை கடவுச்சொல் மாற்றம்|தனியுரிமை கிளிப்போர்டு|தானியங்கி நிரப்பு|மேகம் காப்பு ஒத்திசைவு|அதிகரிப்பு முரண்பாடு|உள்ளூர் காப்பு வரலாறு|சேமிப்பு|காப்பகம் குப்பை|கடவுச்சொல் இறக்குமதி|மறைகுறி ஏற்றுமதி|தோற்றம் தீம் எழுத்துரு|மொழி|கணக்கு உள்நுழைவு|அல்ட்ரா உரிமம்|பதிப்பு புதுப்பிப்பு உதவி',
  ko:'잠금 해제 지문 생체인식|마스터 비밀번호 변경|개인정보 클립보드|자동 완성|클라우드 백업 동기화|증분 동기화 충돌|로컬 백업 기록|저장 공간|보관함 휴지통|비밀번호 가져오기|암호화 내보내기|화면 테마 글꼴|언어|계정 로그인|울트라 라이선스|버전 업데이트 도움말',
  fa:'باز کردن اثر انگشت|تغییر گذرواژه اصلی|حریم خصوصی کلیپ بورد|تکمیل خودکار|ابر پشتیبان همگام سازی|همگام سازی افزایشی تداخل|پشتیبان محلی تاریخچه|فضای ذخیره|بایگانی سطل زباله|ورود گذرواژه|خروجی رمزگذاری|ظاهر پوسته قلم|زبان|حساب ورود|اولترا مجوز|نسخه به روزرسانی راهنما',
  th:'ปลดล็อก ลายนิ้วมือ|เปลี่ยนรหัสผ่านหลัก|ความเป็นส่วนตัว คลิปบอร์ด|กรอกอัตโนมัติ|คลาวด์ สำรอง ซิงค์|ซิงค์ส่วนเพิ่ม ขัดแย้ง|สำรองในเครื่อง ประวัติ|พื้นที่จัดเก็บ|คลัง ถังขยะ|นำเข้ารหัสผ่าน|ส่งออก เข้ารหัส|รูปลักษณ์ ธีม แบบอักษร|ภาษา|บัญชี เข้าสู่ระบบ|อัลตรา ใบอนุญาต|รุ่น อัปเดต ช่วยเหลือ'
};
export function searchSettings(query:string,lang:AppLanguage){
  const normalize=(s:string)=>s.normalize('NFKC').toLocaleLowerCase().trim();
  const words=normalize(query).split(/\s+/).filter(Boolean);
  if(!words.length)return [];
  return SETTINGS_ITEMS.filter(item=>{
    const localized=localizedTerms[lang]?.split('|')[SETTINGS_ITEMS.indexOf(item)]??'';
    const text=normalize([item.de,item.en,item.aliases,localized,pageName(item.page,lang)].join(' '));
    return words.every(word=>text.includes(word));
  });
}
