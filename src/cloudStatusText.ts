import type {AppLanguage} from './i18n';

// Last confirmed sync | saved entries | pending | up to date | unknown | connected
const labels:Record<AppLanguage,string>={
 de:'Letzte bestätigte Synchronisierung|Gesicherte Einträge|Änderungen stehen aus|Keine ausstehenden Änderungen|Status noch nicht geprüft|Verbindung bestätigt',
 en:'Last confirmed sync|Saved entries|Changes pending|No pending changes|Status not checked yet|Connection confirmed',
 'zh-Hans':'上次确认同步|已保存的条目|有待同步的更改|没有待同步的更改|尚未检查状态|连接已确认',
 hi:'अंतिम पुष्ट सिंक|सहेजी गई प्रविष्टियाँ|बदलाव लंबित हैं|कोई बदलाव लंबित नहीं|स्थिति अभी जाँची नहीं गई|कनेक्शन पुष्ट',
 es:'Última sincronización confirmada|Entradas guardadas|Cambios pendientes|Sin cambios pendientes|Estado sin comprobar|Conexión confirmada',
 ar:'آخر مزامنة مؤكدة|الإدخالات المحفوظة|تغييرات معلقة|لا تغييرات معلقة|لم تُفحص الحالة بعد|تم تأكيد الاتصال',
 fr:'Dernière synchronisation confirmée|Entrées enregistrées|Modifications en attente|Aucune modification en attente|État non vérifié|Connexion confirmée',
 bn:'সর্বশেষ নিশ্চিত সিঙ্ক|সংরক্ষিত এন্ট্রি|পরিবর্তন অপেক্ষমাণ|কোনো পরিবর্তন বাকি নেই|অবস্থা যাচাই হয়নি|সংযোগ নিশ্চিত',
 pt:'Última sincronização confirmada|Itens salvos|Alterações pendentes|Sem alterações pendentes|Status ainda não verificado|Conexão confirmada',
 id:'Sinkronisasi terakhir terkonfirmasi|Entri tersimpan|Perubahan tertunda|Tidak ada perubahan tertunda|Status belum diperiksa|Koneksi terkonfirmasi',
 ur:'آخری تصدیق شدہ ہم وقت سازی|محفوظ اندراجات|تبدیلیاں زیر التوا|کوئی تبدیلی زیر التوا نہیں|حالت ابھی نہیں دیکھی گئی|رابطہ تصدیق شدہ',
 ru:'Последняя подтверждённая синхронизация|Сохранённые записи|Есть ожидающие изменения|Нет ожидающих изменений|Статус ещё не проверен|Соединение подтверждено',
 ja:'最後に確認された同期|保存済みの項目|未同期の変更あり|未同期の変更なし|状態は未確認|接続確認済み',
 vi:'Lần đồng bộ được xác nhận gần nhất|Mục đã lưu|Có thay đổi đang chờ|Không có thay đổi đang chờ|Chưa kiểm tra trạng thái|Đã xác nhận kết nối',
 sw:'Usawazishaji wa mwisho uliothibitishwa|Vipengee vilivyohifadhiwa|Mabadiliko yanasubiri|Hakuna mabadiliko yanayosubiri|Hali haijakaguliwa|Muunganisho umethibitishwa',
 tr:'Son onaylanan eşitleme|Kaydedilen kayıtlar|Değişiklikler bekliyor|Bekleyen değişiklik yok|Durum henüz kontrol edilmedi|Bağlantı onaylandı',
 ta:'கடைசியாக உறுதிசெய்த ஒத்திசைவு|சேமித்த பதிவுகள்|மாற்றங்கள் நிலுவையில் உள்ளன|நிலுவை மாற்றங்கள் இல்லை|நிலை இன்னும் சரிபார்க்கப்படவில்லை|இணைப்பு உறுதிசெய்யப்பட்டது',
 ko:'마지막으로 확인된 동기화|저장된 항목|대기 중인 변경 사항|대기 중인 변경 사항 없음|상태 확인 전|연결 확인됨',
 fa:'آخرین همگام‌سازی تأییدشده|موارد ذخیره‌شده|تغییرات در انتظار|تغییر در انتظار نیست|وضعیت بررسی نشده|اتصال تأیید شد',
 th:'การซิงค์ที่ยืนยันล่าสุด|รายการที่บันทึก|มีการเปลี่ยนแปลงรอซิงค์|ไม่มีการเปลี่ยนแปลงค้าง|ยังไม่ได้ตรวจสอบสถานะ|ยืนยันการเชื่อมต่อแล้ว'
};
export function cloudStatusText(language:AppLanguage){
 const [last,count,pending,current,unknown,connected]=labels[language].split('|');
 return {last,count,pending,current,unknown,connected};
}
const controls:Record<AppLanguage,string>={
 de:'Cloud-Synchronisierung|Jetzt synchronisieren|Externe Dateisicherung|Technische Details',
 en:'Cloud synchronization|Sync now|External file backup|Technical details',
 'zh-Hans':'云同步|立即同步|外部文件备份|技术详情',
 hi:'क्लाउड सिंक|अभी सिंक करें|बाहरी फ़ाइल बैकअप|तकनीकी विवरण',
 es:'Sincronización en la nube|Sincronizar ahora|Copia de archivo externa|Detalles técnicos',
 ar:'المزامنة السحابية|زامن الآن|نسخ احتياطي للملفات الخارجية|التفاصيل التقنية',
 fr:'Synchronisation cloud|Synchroniser maintenant|Sauvegarde de fichier externe|Détails techniques',
 bn:'ক্লাউড সিঙ্ক|এখনই সিঙ্ক করুন|বাহ্যিক ফাইল ব্যাকআপ|প্রযুক্তিগত বিবরণ',
 pt:'Sincronização na nuvem|Sincronizar agora|Backup de arquivo externo|Detalhes técnicos',
 id:'Sinkronisasi cloud|Sinkronkan sekarang|Cadangan berkas eksternal|Detail teknis',
 ur:'کلاؤڈ مطابقت سازی|ابھی ہم وقت کریں|بیرونی فائل بیک اپ|تکنیکی تفصیلات',
 ru:'Облачная синхронизация|Синхронизировать сейчас|Внешняя файловая копия|Технические сведения',
 ja:'クラウド同期|今すぐ同期|外部ファイルバックアップ|技術情報',
 vi:'Đồng bộ đám mây|Đồng bộ ngay|Sao lưu tệp bên ngoài|Chi tiết kỹ thuật',
 sw:'Usawazishaji wa wingu|Sawazisha sasa|Nakala ya faili ya nje|Maelezo ya kiufundi',
 tr:'Bulut eşitleme|Şimdi eşitle|Harici dosya yedeği|Teknik ayrıntılar',
 ta:'மேக ஒத்திசைவு|இப்போது ஒத்திசை|வெளிப்புற கோப்பு காப்பு|தொழில்நுட்ப விவரங்கள்',
 ko:'클라우드 동기화|지금 동기화|외부 파일 백업|기술 정보',
 fa:'همگام‌سازی ابری|همگام‌سازی اکنون|پشتیبان فایل خارجی|جزئیات فنی',
 th:'ซิงค์คลาวด์|ซิงค์ตอนนี้|สำรองไฟล์ภายนอก|รายละเอียดทางเทคนิค'
};
export function cloudControlText(language:AppLanguage){
 const [title,sync,external,details]=controls[language].split('|');
 return {title,sync,external,details};
}
