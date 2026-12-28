import Link from "next/link";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Yöntem",
  description:
    "Resimce (emoji) içeren cümleleri düz Türkçeye çevirme projesinin sözlük verisi, kendi modeli, puanları ve sınırları.",
  path: "/yontem",
});

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="mt-12 space-y-4 border-t border-border pt-8 leading-7"
    >
      <h2 id={id} className="text-2xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

export default function MethodPage() {
  return (
    <div className="max-w-reading">
      <h1 className="text-4xl font-bold leading-tight tracking-tight">
        Yöntem
      </h1>
      <p className="mt-6 text-lg leading-8">
        Aynı resimce (emoji) farklı cümlelerde farklı anlamlara gelebilir. Bu projede
        resimcenin cümledeki anlamını bulup cümleyi resimcesiz Türkçeyle yazmayı
        amaçlıyoruz.
      </p>

      <Section id="sozluk-verisi" title="Sözlük verisi">
        <p>
          Resimcelerin listesini Unicode Emoji 17.0’dan, adlarını ise Unicode’un
          dil verilerini topladığı CLDR 49.1.0’dan aldık. Sözlükte Türkçenin
          yanında Azerbaycan Türkçesi, Özbekçe, Türkmence, Kazakça, Kırgızca,
          Başkurtça, Çuvaşça ve Uygurca için yer ayırdık.
        </p>
        <p>
          Bu kaynakta Tatarca ve Yakutça resimce adları bulunmamaktadır. Uygurca
          adların ise yalnızca bir kısmı vardır. Kaynakta olmayan adları tahmin
          etmek yerine boş bıraktık.
        </p>
        <p>
          Sözlükte Ortak Türk Alfabesi’yle yazımlar da bulunmaktadır. Bu
          yazımlar henüz öğretmen kontrolünden geçmedi, bu nedenle hatalı
          olabilir.
        </p>
      </Section>

      <Section id="model" title="Projenin modelleri">
        <p>
          Çeviri bölümünde Google Gemini’nin yanında bizim eğittiğimiz iki model
          çalışır. Bizim modellerimiz cümleyi yeniden yazmaz. Her resimcenin
          cümledeki anlamını sevgi, teşekkür, gülme, alay, üzüntü, öfke, onay,
          kutlama, rica, şaşkınlık ve düz anlam arasından seçer. Emin
          olamadıklarında anlamı belirsiz bırakırlar.
        </p>
        <p>
          Resimce bir sözcüğün yerine yazıldıysa cümle eksik kalır. Örneğin “Bu
          akşam 🍕 yiyelim mi?” cümlesinde “pizza” sözcüğü yoktur. Model düz
          anlamı seçtiğinde bu sözcüğü bizim hazırladığımız bir listeden alıp
          ayraç içinde ekliyoruz. Sözcüğün eksik olduğunu model değil,
          resimceden sonra gelen sözcüğe bakan bir kural belirler. Bu kural
          bazen yanılabilir.
        </p>
        <p>
          Yalnızca resimcelerden oluşan mesajlarda çevrilecek bir cümle yoktur.
          Büyük model seçildiğinde, arka arkaya 2 ile 12 arasında resimce
          yazılan böyle mesajların cümlesini deneysel üçüncü bir modelimiz
          yazar. Örneğin 🍕🎬 yazıldığında “Pizza yiyip film izleyeceğiz.”
          gibi bir cümle kurar. Sayfa bu cümleyi “Deneysel” olarak belirtir.
        </p>
        <p>
          Büyük model bizim sunucumuzda çalışır. Seçildiğinde yazılan metin bu
          sunucuya gider, ama orada kaydedilmez. Küçük model tarayıcıda çalışır
          ve metni bir yere göndermez. Büyük model yanıt vermezse sonucu küçük
          model verir, sayfa da bunu belirtir.
        </p>
        <p>
          Büyük model için Türkçe metinlerle önceden eğitilmiş BERTurk’ü, küçük
          model için aynı yöntemin daha küçük bir örneği olan Türkçe ELECTRA’yı
          kullandık. İki modeli de resimceli Türkçe cümlelerle bu iş için
          eğittik. Küçük model, eğitimde büyük modelin yanıtlarından da
          yararlandı.
        </p>
        <p>
          Anlam etiketlerini açık lisanslı iki yapay zekâ modeli, Gemma 4 ve
          Qwen3.5, birbirinden bağımsız hazırladı. İkisi 6.250 örneğin
          %70,4’ünde aynı anlamı seçti. Yalnızca bu 4.401 örneği kullandık. Az
          rastlanan anlamlar için Gemma 4’e örnek cümleler yazdırdık, bazı
          cümlelerde de resimceyi başka bir resimceyle değiştirdik. Rastgele
          harflerden oluşan anlamsız metinler de ekledik.
        </p>
        <p>
          Ek örneklerin çoğunu Qwen3.5, kutlama cümlelerinin bir bölümü ile
          anlamsız metinleri DeepSeek denetledi. Verilmek istenen anlamı
          onayladıkları 6.548 ek örneği yalnızca eğitimde kullandık. Büyük
          harfle ve Türkçe harfler olmadan yazılan mesajları da tanısınlar diye
          cümlelerin bir bölümünü bu biçimlerde yeniden yazdık.
        </p>
        <p>
          Modelleri, eğitimde görmedikleri 878 gerçek örnekte sınadık. Büyük
          modelin seçimi örneklerin %92,1’inde, küçük modelinki %90,4’ünde
          etiketle aynıydı. Cümleye bakmadan her resimceye en sık anlamını veren
          basit yöntemde bu oran %81,8’dir.
        </p>
        <p>
          Yapay zekâya yazdırdığımız 110 yeni cümlede ise büyük model 106, küçük
          model 105 kez beklenen anlamı seçti. Aynı cümleler büyük harfle
          yazıldığında bu sayılar 98’e ve 99’a düştü.
        </p>
        <p>
          Bu oranlar, modellerin yapay zekâ etiketleriyle uyumunu gösterir,
          doğruluk oranı olarak okunmamalıdır. Sınama yalnızca iki yapay zekânın
          anlaştığı örneklerle yapıldığı için anlamı tartışmalı cümleler bu
          oranların dışındadır. Modeller gülme, sevgi ve şaşkınlığı iyi, alay ve
          öfkeyi daha zayıf ayırt etmektedir.
        </p>
        <p>
          Cümle yazan deneysel modeli, Türkçe VBART modelinin üzerine eğittik.
          Eğitimde kullandığımız resimce ve cümle çiftlerinin yaklaşık 9.400’ünü
          Claude adlı yapay zekâ yazdı, 4.000’ini hazırladığımız sözcük
          listelerinden bir program kurdu. Bu çiftleri insanlar yazmadı ve tek
          tek denetlemedi.
        </p>
        <p>
          Bu modeli eğitimde görmediği 299 mesajla sınadık. Cümleleri, hangi
          modelin yazdığını bilmeyen yapay zekâ puanlayıcıları okudu. Cümlelerin
          %72’sini uygun, %26’sını kısmen uygun, %2’sini yanlış buldular. İlk
          sürümde uygun bulunanların oranı %16’ydı. Puanlayıcılar da yapay zekâ
          olduğu için bu oranlar insanların değerlendirmesinin yerini tutmaz.
        </p>
      </Section>

      <Section id="puanlar" title="Puanlar ne anlatıyor?">
        <p>
          Her çeviride iki ayrı puana yer veriyoruz. Farklı şeyleri ölçtükleri
          için bu puanları toplamıyor ve ortalamalarını almıyoruz.
        </p>
        <h3 className="font-bold">Bağlam içinde yorumlama oranı</h3>
        <p>
          Sistemin cümledeki resimcelerin kaçını yorumlayabildiğini gösterir.
          Örneğin dört resimceden üçü yorumlanabildiyse oran %75 olur. Bu oran
          yorumların doğru olduğu anlamına gelmez, çünkü sistem bir resimceyi
          yanlış da yorumlayabilir.
        </p>
        <h3 className="font-bold">Tek başına anlaşılırlık</h3>
        <p>
          Bir resimcenin cümle olmadan ne kadar anlaşıldığını gösterir. Bu puanı
          “On the Context-Free Ambiguity of Emoji” araştırmasının açık verisiyle
          hesapladık. Araştırmada katılımcılar 1.319 resimceyi yanında bir metin
          olmadan görüp her birini tek sözcükle anlatmıştır. Her resimce için 22
          ile 33 arasında yanıt vardır.
        </p>
        <p>
          Puan, en çok verilen sözcüğün yanıt sayısının bütün yanıtlara
          bölünmesiyle bulunur. Örneğin 30 kişiden 24’ü aynı sözcüğü yazdıysa
          puan %80 olur. Saymadan önce büyük harfleri küçülttük. Bir sözcüğün
          İngilizce çoğul, “-ing” ve “-ed” ekli biçimlerini de yalın biçimi aynı
          resimce için yazılmışsa onunla birlikte saydık. Eş anlamlı sözcükleri
          birleştirmedik, bu nedenle puan gerçek anlaşmadan düşük çıkabilir.
        </p>
        <p>
          Metnin puanı, içindeki resimcelerin puanlarının ortalamasıdır. Ten
          rengi veya cinsiyet belirten bir resimcenin kendi verisi yoksa bunları
          belirtmeyen biçimin puanını kullanıyor ve bunu puanın yanında
          yazıyoruz. Bayraklar ve yeni resimceler gibi verisi olmayanlar için
          “Bu resimce için veri yok” yazıyoruz ve bunları ortalamaya katmıyoruz.
        </p>
        <p>
          Bu araştırmanın katılımcıları ABD’de yaşıyordu ve %97’sinin ana dili
          İngilizceydi. Türkçe konuşanlar aynı resimceleri başka biçimde
          anlayabilir. Bu nedenle puan, projenin kendi verisi hazır olana kadar
          kullandığımız geçici bir ölçüdür.
        </p>
      </Section>

      <Section id="anket" title="Anket">
        <p>
          Lise öğrencileriyle yetişkinlerin resimceye bakışını karşılaştırmak
          için bir anket yaptık. Ankete 462 öğrenci ile 142 öğretmen, veli ve
          diğer yetişkin olmak üzere 604 kişi katıldı.
        </p>
        <ul className="list-disc space-y-2 pl-6">
          <li>
            Resimceyi sık sık kullananların oranı öğrencilerde %29,6,
            yetişkinlerde %38,7’dir. Yaş grubu ile kullanım sıklığı
            arasındaki ilişki zayıftır (r = 0,09).
          </li>
          <li>
            Resimcenin yazıyla ifade becerisini azaltabileceğini düşünenlerin
            oranı yetişkinlerde %58,5, öğrencilerde %33,8’dir.
          </li>
          <li>
            Katılımcıların %83,6’sı, yalnızca resimceyle oluşturulan bir öykünün
            yazılı bir öykü kadar duygu ve düşünce aktaramayacağını düşünüyor.
          </li>
        </ul>
        <p>
          Katılımcılar resimceyi yazının yerini alan değil, yazıyı destekleyen
          bir araç olarak görüyor.
        </p>
      </Section>

      <Section id="sinirlar" title="Sınırlar">
        <p>
          Anketi tek bir okulun çevresinde uyguladık. Anket katılımcıların
          görüşlerini ölçer. Öğrencilerle yetişkinlerin belirli bir resimceyi
          aynı biçimde anlayıp anlamadığını göstermez.
        </p>
        <p>
          Kullandığımız ve kullanmayı planladığımız kaynakları{" "}
          <Link
            href="/kaynakca"
            className="underline underline-offset-4 hover:text-muted"
          >
            kaynakça sayfasında
          </Link>{" "}
          listeledik.
        </p>
      </Section>
    </div>
  );
}
