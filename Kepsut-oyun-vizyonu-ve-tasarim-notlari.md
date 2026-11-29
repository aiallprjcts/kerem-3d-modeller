# Kepsut Sürüşü — Oyun vizyonu ve tasarım notları

29 Kasım 2026 · Google Antigravity’de Gemini Pro 2 orkestrasyonu ve ChatGPT, Claude, DeepSeek arasında paylaşım için.

**Oyunun özü.** Büyükşehirlerde başkasının yanında çalışmış bir usta Kepsut’a döner, dedesinden kalan yeri yeniden işler hâle getirir ve kendi işini kurar. Oyuncu uygun fiyatlı, az rastlanan ve potansiyeli olan araçları bulur, arızalarını teşhis edip onarır ve yeniden piyasaya kazandırır. Kepsut’ta çalışmak, insanlarla karşılaşmak ve daha önce görmediği yerlere gitmek de oyuncunun geri dönüş sebebidir.

## Kullanıcının anlattığı hikâye ve dünya

- **Memlekete dönüş.** Karakter Bursa, İstanbul ve İzmir’de çalışmıştır. Büyükşehir hayatı ona uygun gelmez ve başkalarının yanında kapasitesini kullanamadığını hisseder. Kendi vizyonunu uygulamak için Kepsut’a döner.
- **İlk kapı açılışı.** Dededen kalan yer örümcek ağlarıyla kaplı, tozlu, nemli ve su almıştır. Oyuncu temizler, su alma sorununu giderir, malzemelerini düzenler ve ışıkları ayarlar. Zamanla atölye büyür ve karakterin kendi kararlarının izini taşır.
- **Dedenin pamuk tarama işi.** Köylüler eski yastık ve yorgan pamuklarını çuvallarla getirirdi. Bir tarafta pamuk çomakla çırpılır, makineden öbür tarafta kar gibi beyaz ve yumuşak çıkardı. Dede pamuğu çuvallara özenle yerleştirir ve makul ücretle geri verirdi. Bu faaliyet atölyenin yerel bağlarını anlatır. Oyunda küçük bir yan iş olarak ele alınabilir.
- **İlk ulaşım.** Başlangıçta bisiklet ve ara sıra kullanılan eski, kırmızı bir Mobylette 51 var. Kullanıcı uygun 3B modeli sonradan bulup sağlayabilir. Modelin tam yılı ve alt tipi açık.
- **Araç işi.** Oyuncu Türkiye’nin farklı yerlerinden fiyatına göre değerli, niş araçlar bulur. Sanal ilanları inceler, araçları Kepsut’taki atölyesinde iyi duruma getirir ve yine sanal ilanlarla satar. Uygun parçaları internetten sipariş eder. Araçtan çıkan kullanılabilir parçaları değerlendirir, sattığında oyun içindeki PTT’ye götürüp yollar.
- **Kepsut’un ritmi.** Perşembe pazarı kalabalıklaşır ve köylüler ilçeye gelir. Oyuncu eski atölyeleri, tarlaları ve bahçeleri keşfeder. Kayaca’ya gider, su doldurur veya yüzmeye gider. Uçağa binip çevreyi havadan da gezebilir. Uçuşun nasıl erişilebilir olacağı açık.
- **Öğrenme.** Oyuncu kütüphaneye ve Halk Eğitim’e gider. Oyun içinde çıraklık ve ustalık belgeleriyle gelişir. Araç bakımını, parçaların adını ve görevini, normal ve arızalı seslerin farkını etkileşimle öğrenir. Belgelerin gerçek kurum süreçlerini ne kadar yakından yansıtacağı henüz belirlenmedi.

## Görüşmede netleşen tasarım kararları

| Sorulan soru | Kullanıcının cevabından çıkan karar |
|---|---|
| Oyuncu ertesi gün neden geri dönsün? | Kepsut’ta yeni yer görmek, yeni araç fırsatı bulmak, bir aracı tekrar yola çıkarmak veya satışını tamamlamak için. |
| İlk gün atölyenin kapısını açınca neyle karşılaşsın? | Dededen kalma, nemli, su alan ve tozlanmış bir yer. Atölyenin dönüşümü oyuncunun kendi emeğiyle görünür olmalı. |
| İlk bakım ve tamir deneyimi nasıl başlasın? | Bisiklet ve kırmızı Mobylette 51 başlangıç araçları olsun. Parçayı, bakımı ve sesleri öğreten simülasyon bunlarla başlayabilir. İlk kesin arıza kullanıcı tarafından seçilmedi. Teknik senaryo araştırmaya bırakıldı. |

## İlk oynanabilir bölüm için tasarım önerisi

1. **Atölyeyi aç.** Oyuncu kapıdan girer, su alan noktayı ve tozlanmış tezgâhı görür. İlk temizlikten sonra bir alet köşesi ve bisikleti kaldırabileceği alan açılır. Oyuncu ışığı yaktığında yaptığı iş mekânda görünür olur.
2. **Bisikleti kontrol et.** Lastik, ön ve arka fren, zincir ve tekerleği tanı. Önerilen ilk sorun düşük lastik basıncı ve kuru zincir. Oyuncu tekeri çevirip sesi dinler, basıncı kontrol eder ve bakım öncesiyle sonrasını karşılaştırır. Kısa bir mahalle turu, bakımın sonucunu sürüşte gösterir. [Trek, sürüş öncesi kontrol](https://www.trekbikes.com/us/en_US/pre-ride-checklist/) · [Trek, zincir bakımı](https://www.trekbikes.com/ie/en_IE/service/at-home-maintenance/)
3. **Mobylette’i tanı.** Önerilen ilk vaka, motorun çalıştıktan sonra zaman zaman teklemesi. Oyuncu normal ve sorunlu sesi karşılaştırır, ateşleme ve yakıt beslemesine ilişkin ipuçlarını inceler ve bulgusuyla teşhisini sınar. İlk öğretici vakada kirlenmiş buji bir seçenek. Aynı belirti sonraki bir vakada başka bir nedenden gelebilir. Sonuç, soğuk çalıştırma, rölanti ve kısa deneme sürüşüyle oyun içinde doğrulanır. [Niterra/NGK, buji kirlenmesi ve tekleme](https://www.ngkntk.com/newsroom/feature/emea/2020/tips-and-tricks-on-avoiding-the-most-common-ignition-problems/)
4. **İlk ticari döngüyü tamamla.** Oyuncu daha sonra bütçesine uygun ilk satılık aracı seçer. İlan bedeli, nakliye ve parça maliyetini karşılaştırır. Teşhis, onarım ve testten sonra araçla ilgili bulgularını sanal ilana yazar. Elden çıkan kullanılabilir parçayı ayrı satıp PTT’den gönderebilir.

Bisiklet ve Mobylette’in olup biten hikâyeyi birbirine bağlayan başlangıç araçları olarak kalması bir tasarım önerisidir. İlk satılan aracın hangisi olacağı açık.

## Bakım ve sesle teşhis nasıl oynanır?

- **Belirti → tahmin → kontrol → işlem → yeniden test.** Parça kartı adını, görevini, aracın neresinde olduğunu ve hangi kontrolün neyi gösterdiğini anlatır. Öğreticide kontrol ipuçları görünür. Sonraki vakalarda oyuncu uygun kontrolü ve parçayı kendisi seçer. Sonuç ekranı hangi bulgunun teşhisi desteklediğini açıklar. [SCS, Driving Academy senaryo yaklaşımı](https://blog.scssoft.com/2024/09/152-update-driving-academy.html)
- **Ses bir ipucudur.** Bisiklette teker dönüşü, zincir ve fren ayrı dinlenebilir. Mobylette için çalıştırma, sağlıklı rölanti, gaz verilmesi ve tekleme örnekleri ayrı tutulur. Her örnekte devir ve yük koşulu belirtilir. Tekleme duyulduğunda doğrudan parça adı gösterilmez. Ekrandaki belirti metni, sesi duyamayan oyuncunun da aynı teşhis akışını takip etmesini sağlar.
- **Varyantı model belirler.** Kırmızı aracın referans görselleri veya 3B modeli gelince yıl, alt tip ve motor eşleştirilir. Örneğin 51V ve 51VL için parça kataloğunda farklı elektrik tertibatı gösterilir. Parça kartları, buji tipi ve ayar değerleri seçilen araçla uyuşan üretici belgesinden alınır. Satın alınacak ya da indirilecek model ve sesler için oyunda kullanıma uygun lisans kayıt altına alınır. [Motobécane, 51V ve 51VL parça kataloğu](https://motobecane.s3.eu-west-1.amazonaws.com/document/telechargement/mpr-51v51vl.pdf)
- **Ekonomi görünür olsun.** Bir aracın maliyetinde araç bedeli, taşıma ve kullanılan parçalar görülebilir. Oyuncu onardığı parça ile değiştirdiği parçayı birbirinden ayırt edebilir. Satıştan sonra aracın ve elden çıkan parçaların hesabı görülebilir. Fiyatlar, teslim süreleri ve kâr oranları oynanışta denenmesi gereken açık tasarım kararlarıdır.

## Mevcut projeyle bağlantı

29 Kasım 2026 tarihli salt okunur incelemede ana oyunda Kasapzade haritası, Koop avlusu, garaj tercihleri, paralel park, kargo yükleme ve teslimat, Crafter yolcu etkileşimi ve uçuş bulundu. Bu akışlar yeni hikâyenin kullanabileceği bir temel. Atölye restorasyonu, parça teşhis eğitimi, sanal ilan işlemleri ve kalıcı iş ilerlemesi bu vizyonda tarif edilen yeni oyun alanları.

İncelenen sürümde ayrıntılı aktarma organı, uçuş, ses, AI trafik ve sinyal modülleri ayrı dosyalardaydı. Sunucu bunları listeliyordu, ancak ana sürüş döngüsü çağırmıyordu. Trafik bağlanacağı zaman ana oyunun `roads` alanındaki `Map` yapısının modüllerin beklediği yol kayıtlarıyla uyumu ayrıca doğrulanmalı.

## Açık kararlar

- Pamuk tarama makinesi açılışta yerinde mi duruyor, yoksa sonradan bulunup restore mi ediliyor?
- Oyuncu ilk hafta vaktini serbestçe mi planlıyor, yoksa atölye hazırlığı ve ilk bakım kısa görevlerle mi açılıyor?
- Kırmızı Mobylette’in referans görselleri, alt tipi ve ilk satılık otomobil ne olacak?
- Türkiye’nin diğer şehirlerindeki alımlar ilan, görüşme ve nakliyeyle mi temsil edilecek, yoksa bazıları gidilebilir bölge mi olacak?
- Perşembe pazarı hangi oynanış fırsatlarını değiştiriyor? Örneğin parça bulma, müşteriyle karşılaşma veya pamuk işi.
- Kurslar ve belgeler hangi yetenekleri veya işleri açıyor? Oyuncu öğrenme başarısını hangi uygulamalı görevde kanıtlıyor?

Bu belge görüşmede anlatılan vizyonu ve araştırmadan çıkan önerileri devreder. Açık kararlar kesinleşmiş özellik sayılmamalı.
