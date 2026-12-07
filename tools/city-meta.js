// شهرها: نام فایل | نام فارسی | جمعیت تقریبی شهر (فقط برای ترتیب «شهرهای بزرگ اول»)
// ترتیب فایل‌ها: هر خط = basename|نام_فارسی|جمعیت
// جمعیت‌ها تخمینی هستند و فقط برای مرتب‌سازی استفاده می‌شوند.
const META_TEXT = `
Abadan|آبادان|230000
Abadeh|آباده|60000
Abbasabad|عباس‌آباد|15000
Abdanan_County|آبدانان|45000
Abhar|ابهر|100000
Abumusa|ابوموسی|5000
Abyek|آبیک|85000
Aghajari|آغاجاری|20000
Ahar|اهر|100000
Ahvaz|اهواز|1180000
Ajabshir|عجب‌شیر|35000
Alborz|البرز|35000
Aligudarz|الیگودرز|95000
Amol|آمل|230000
Anar|انار|25000
Anbarabad|عنبرآباد|25000
Andika|آندیکا|15000
Andimeshk|اندیمشک|140000
Aqqala|آق‌قلا|35000
Arak|اراک|520000
Aran_and_Bidgol|آران و بیدگل|140000
Ardal|اردال|10000
Ardebil|اردبیل|580000
Ardekan|اردکان|60000
Ardestan|اردستان|25000
Arsanjan|ارسنجان|25000
Asadabad|اسدآباد|55000
Asaluyeh|عسلویه|15000
Ashkezar|اشکذر|25000
Ashtian|آشتیان|20000
Astan-e-Ashrafieh|آستانه اشرفیه|45000
Astara|آستارا|50000
Avaj|آوج|15000
Azadshahr|آزادشهر|25000
Azarshahr|آذرشهر|45000
Azna|ازنا|50000
Babol|بابل|250000
Babolsar|بابلسر|55000
Bafq|بافق|45000
Baft|بافت|40000
Baghmalek|باغ‌ملک|25000
Bahar|بهار|35000
Baharestan|بهارستان|250000
Bahmai|بهمئی|15000
Bajestan|بجستان|25000
Bakharz|باخرز|15000
Bam|بم|130000
Bandar-e-Abbas|بندر عباس|600000
Bandar-e-Anzali|بندر انزلی|140000
Bandar-e-Gaz|بندر گز|25000
Bandar-e-Lengeh|بندر لنگه|30000
Bandar-e-Mahshahr|بندر ماهشهر|160000
Baneh|بانه|115000
Bardaskan|بردسکن|35000
Bardsir|بردسیر|30000
Barkhar|برخوار|25000
Bashagard|بشاگرد|8000
Basht|باشت|15000
Bastak|بستک|25000
Bavanat|بوانات|15000
Bavi|باوی|25000
Behbahan|بهبهان|110000
Behshahr|بهشهر|95000
Ben|بن|30000
Bijar|بیجار|55000
Bilehsavar|بیله‌سوار|20000
Binalud|بینالود|15000
Birjand|بیرجند|235000
Bojnurd|بجنورد|225000
Bonab|بناب|55000
Borujen|بروجن|55000
Borujerd|بروجرد|230000
Boshruyeh|بشرویه|20000
Bostanabad|بستان‌آباد|25000
Buin_Zahra|بوئین‌زهرا|25000
Bukan|بوکان|175000
Bushehr|بوشهر|225000
Buyerahmad|بویراحمد|20000
Chabahar|چابهار|110000
Chadegan|چادگان|15000
Chalus|چالوس|65000
Charam|چرام|15000
Chardavol|چرداول|20000
Charuymaq|چاراویماق|15000
Chenaran|چناران|55000
City_of_Tehran|شهر تهران|8700000
Dalagan|دلگان|15000
Dalahu|دالاهو|20000
Damavand|دماوند|100000
Damghan|دامغان|65000
Darab|داراب|65000
Dargaz|درگز|55000
Darmian|درمیان|15000
Darreh_Shahr_County|دره‌شهر|25000
Dasht-e-Azadegan|دشت آزادگان|25000
Dashtestan|دشتستان|30000
Dashti|دشتی|20000
Davarzan|داورزن|15000
Dehaqan|دهاقان|25000
Dehgolan|دهگلان|25000
Dehloran_County|دهلران|45000
Deylam|دیلم|15000
Deyr|دیر|20000
Dezful|دزفول|260000
Divandareh|دیواندره|55000
Doreh|دوره|15000
Dorud|دورود|110000
Eqlid|اقلید|55000
Esfarayen_County|اسفراین|60000
Eshtehard|اشتهارد|30000
Eslamabad-e_Gharb|اسلام‌آباد غرب|95000
Estahban|استهبان|35000
Eyvan_County|ایوان|45000
Fahraj|فهرج|15000
Falaverjan| فلاورجان|35000
Famenin|فامنین|15000
Farahan|فراهان|15000
Fariman|فریمان|45000
Farsan|فارسان|30000
Faruj|فاروج|15000
Fasa|فسا|110000
Ferdows|فردوس|25000
Fereydunkenar|فریدونکنار|35000
Firuzeh|فیروزه|15000
Firuzkuh|فیروزکوه|30000
Fuman|فومن|35000
Gachsaran|گچساران|55000
Galikash|گالیکش|15000
Galugah|گلوگاه|25000
Garmeh|گرمه|15000
Garmi|گرمی|30000
Garmsar|گرمسار|60000
Genaveh|گناوه|70000
Ghaemshahr|قائم‌شهر|230000
Ghaenat|قائنات|45000
Gharchak|قرچک|260000
Ghorveh|قروه|45000
Gilan-e-Gharb|گیلان غرب|25000
Golpayegan|گلپایگان|55000
Gomishan|گمیشان|15000
Gonabad|گناباد|45000
Gonbad-e-Kavus|گنبد کاووس|160000
Gorgan|گرگان|360000
Gotvand|گتوند|25000
Hajiabad|حاجی‌آباد|20000
Hamedan|همدان|550000
Hamidieh|حمیدیه|25000
Hamun|هامون|15000
Harsin|هرسین|25000
Hashtrud|هشترود|20000
Hendijan|هندیجان|30000
Heris|هریس|25000
Hoveyzeh|هویزه|25000
Ijrud|ایجرود|15000
Ilam|ایلام|200000
Iranshahr|ایرانشهر|100000
Isfahan|اصفهان|2200000
Isfahan_County|شهرستان اصفهان|2200000
Islamshahr|اسلام‌شهر|420000
Izeh|ایذه|90000
Jahrom|جهرم|140000
Jajrom|جاجرم|25000
Jam|جام|20000
Jask|جاسک|25000
Javanrud|جوانرود|55000
Jiroft|جیرفت|110000
Jolfa|جلفا|10000
Jowayin|جوین|15000
Juybar|جویبار|35000
Kabutarahang|کبودراهنگ|30000
Kahlkhal|خلخال|45000
Kahnuj|کهنوج|45000
Kalaleh|کلاله|25000
Kalat|کلات|20000
Kaleybar|کلیبر|20000
Kamyaran|کامیاران|55000
Kangan|کنگان|35000
kangavar|کنگاور|55000
Karaj|کرج|1970000
Karun|کارون|25000
Kashan|کاشان|300000
Kashmar|کاشمر|105000
Kavar|کوار|25000
Kazerun|کازرون|95000
Kelardasht|کلاردشت|20000
Kerman|کرمان|750000
Kermanshah|کرمانشاه|950000
Khaf|خاف|45000
Khalilabad|خلیل‌آباد|25000
Khansar|خوانسار|25000
Kharameh|خرامه|25000
Khash|خاش|45000
Khatam|خاتم|15000
Khoda_Afarin|خداآفرین|15000
Khodabandeh|خدابنده|25000
Khomeini_Shahr|خمینی‌شهر|250000
Khondab|خنداب|15000
Khonj|خنج|25000
Khoramabad|خرم‌آباد|400000
Khorambid|خرم‌بید|20000
Khoramdareh|خرمدره|60000
Khoramshahr|خرمشهر|140000
Khoy|خوی|200000
Khur_and_Biabanak|خور و بیابانک|15000
Kiar|کیار|20000
Kohkiluyeh|کهگیلویه|15000
Komijan|کمیجان|15000
Konarak|کنارک|35000
Kordkuy|کردکوی|40000
Kosar|کوثر|15000
Kuhbanan|کوهبنان|25000
Kuhdasht|کوهدشت|115000
Kuhrang|کوهرنگ|15000
Lahijan|لاهیجان|110000
Lamerd|لامرد|35000
Langerud|لنگرود|80000
Larestan|لارستان|35000
Lenjan|لنجان|35000
Lordegan|لردگان|45000
Mahabad|مهاباد|170000
Mahmudabad|محمودآباد|30000
Mahneshan|ماه‌نشان|15000
Mahvelat|مه‌ولات|25000
Maku|ماکو|50000
Malard|ملارد|250000
Malayer|ملایر|180000
Malekshahi|ملکشاهی|20000
Mamasani|ممسنی|25000
Maneh_and_Samalqan|مانه و سملقان|25000
Manujan|منوجان|25000
Maragheh|مراغه|180000
Marand|مرند|130000
Maraveh_Tapeh|مراوه‌تپه|15000
Marivan|مریوان|110000
Marvdasht|مرودشت|155000
Masal|ماسال|25000
Mashhad|مشهد|3400000
Masjedsoleyman|مسجدسلیمان|110000
Mehr|مهر|25000
Mehran_County|مهران|25000
Mehriz|مهریز|35000
Meshkinshahr|مشگین‌شهر|85000
Meybod|میبد|90000
Miami|میامی|25000
Miandoab|میاندوآب|100000
Miandorud|میانرود|25000
Mianeh|میانه|100000
Minab|میناب|75000
Minudasht|مینودشت|30000
Mirjaveh|میرجاوه|15000
Mobarakeh|مبارکه|70000
Naghadeh|نقده|80000
Nahavand| نهاوند|75000
Nain|نائین|30000
Najafabad|نجف‌آباد|240000
Namin|نمین|25000
Narmashir|نرماشیر|15000
Natanz|نطنز|30000
Nehbandan|نهبندان|25000
Neka|نکا|60000
Neyriz|نی‌ریز|35000
Neyshabur|نیشابور|270000
Nikshahr|نیک‌شهر|25000
Nimruz|نیمروز|15000
Nir|نیر|15000
Noshahr|نوشهر|60000
Nur|نور|30000
Omidieh|امیدیه|35000
Parsabad|پارس‌آباد|95000
Parsian|پارسیان|20000
Pasargad|پاسارگاد|15000
Paveh|پاوه|30000
Piranshahr|پیرانشهر|95000
Poldasht|پلدشت|15000
Pol-e-Dokhtar|پل‌دختر|30000
Qasr-e-Shirin|قصر شیرین|25000
Qazvin|قزوین|420000
Qeshm|قشم|45000
Qir_and_Karzin|قیر و کارزین|25000
Qom|قم|1250000
Quchan|قوچان|105000
Rabor|رابر|15000
Rafsanjan|رفسنجان|165000
Ramhormoz|رامهرمز|75000
Ramian|رامیان|15000
Ramsar|رامسر|35000
Ramshir|رامشیر|25000
Rasht|رشت|700000
Ravansar|روانسر|25000
Ravar|راور|45000
Raz_and_Jargalan|راز و جرگلان|15000
Razan|رزن|25000
Rey|ری|350000
Rezvanshahr|رضوانشهر|20000
Robatkarim|رباط‌کریم|200000
Roshtkhar|رشتخوار|25000
Rostam|رستم|20000
Rudan|رودان|45000
Rudbar|رودبار|35000
Rudsar|رودسر|35000
Rumeshkhan|رومشکان|20000
Sabzevar|سبزوار|250000
Sahneh|صحنه|30000
Sahreza|شهرضا|135000
Salas-e_Babajani|ثلاث باباجانی|20000
Salmas|سلماس|85000
Saman|سامان|20000
Sanandaj|سنندج|410000
Saqqez|سقز|145000
Sarab|سراب|45000
Sarakhs|سرخس|45000
Saravan|سراوان|70000
Sarayan|سرایان|25000
Sarbaz|سرباز|20000
Sarbisheh|سربیشه|15000
Sardasht|سردشت|45000
Sareyn|سرعین|20000
Sari|ساری|320000
Sarvestan|سروستان|25000
Savadkuh-e-Shomali|سوادکوه شمالی|15000
Savdkuh|سوادکوه|20000
Saveh|ساوه|200000
Savojbolagh|ساوجبلاغ|250000
Selseleh|سلسله|25000
Semirom|سمیرم|35000
Semnan|سمنان|190000
Sepidan|سپیدان|25000
Shabestar|شبستر|25000
Shadegan|شادگان|45000
Shaft|شفت|20000
Shahindezh|شاهین‌دژ|35000
Shahmirzad|شهمیرزاد|15000
Shahr-e-Babak|شهر بابک|55000
Shahriar|شهریار|280000
Shahrud|شاهرود|155000
Sharekurd|شهرکرد|190000
Shazand|شازند|25000
Shemiranat|شمیرانات|300000
Shiraz|شیراز|1870000
Shirwan|شیروان|85000
Showt|شوط|25000
Shush|شوش|65000
Shushtar|شوشتر|100000
Sib_and_Suran|سیب و سوران|20000
Simorgh|سیمرغ|15000
Sirjan|سیرجان|210000
Sirvan|سیروان|15000
Soltanieh|سلطانیه|15000
Sonqor|سنقر|45000
Sorkheh|سرخه|15000
Sowme'eh_Sara|صومعه‌سرا|25000
Tabas|طبس|45000
Tabriz|تبریز|1600000
Tafresh|تفرش|25000
Taft|تفت|20000
Takab|تکاب|55000
Takestan|تاکستان|85000
Taleghan|طالقان|25000
Talesh|تالش|45000
Tangestan|تنگستان|25000
Taybad|تایباد|55000
Tehran|تهران|8700000
Tiran_and_Karvan|تیران و کرون|25000
Tonekabon|تنکابن|50000
Torbat-e-Heydarieh|تربت حیدریه|140000
Torbat-e-jam|تربت جام|100000
Tuyserkan|تویسرکان|45000
Urumia|ارومیه|800000
Varamin|ورامین|230000
Varzaqan|ورزقان|25000
Yazd|یزد|530000
Zahak|زهک|15000
Zahedan|زاهدان|620000
Zanjan|زنجان|430000
Zarand|زرند|60000
Zarandieh|زرندیه|25000
Zarindasht|زرین‌دشت|25000
Zaveh|زاوه|15000
Zirkuh|زیرکوه|15000
_بدون_شهر|بدون شهر|0
_بدون_منطقه|بدون منطقه|0
مازندران|مازندران (کل استان)|0
`;

function parseMeta() {
  const map = new Map();
  for (const line of META_TEXT.split('\n')) {
    const t = line.trim();
    if (!t) continue;
    const [base, fa, pop] = t.split('|');
    map.set(base, { fa: fa.trim(), pop: parseInt(pop, 10) || 0 });
  }
  return map;
}

module.exports = { parseMeta };
