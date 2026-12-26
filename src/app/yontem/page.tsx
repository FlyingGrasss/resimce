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

      <Section id="model" title="Projenin modeli">
        <p>
          Çeviri sayfasında iki sistem yan yana çalışır: Google Gemini ve bizim
          eğittiğimiz model. Bizim modelimiz cümleyi yeniden yazmaz. Her
          resimcenin cümledeki anlamını sevgi, teşekkür, gülme, alay, üzüntü,
          öfke, onay, kutlama, rica, şaşkınlık ve düz anlam arasından seçer.
          Emin olamadığında anlamı belirsiz bırakır. Model tarayıcıda çalışır,
          yazılan metni bir yere göndermez.
        </p>
        <p>
          Modelde iki yöntemi birlikte kullandık. TF-IDF, bir cümledeki
          sözcüklere ne kadar ayırt edici olduklarına göre ağırlık verir.
          Lojistik regresyon ise bu ağırlıklara ve resimcenin kendisine bakarak
          olası anlamlar arasından seçim yapar.
        </p>
        <p>
          Eğitimde resimce içeren 6.250 Türkçe örnek kullandık. Örneklerin
          anlam etiketlerini açık lisanslı Qwen3 8B yapay zekâ modeli hazırladı.
          Modelimizi, eğitimde görmediği 1.250 örnekte sınadık. Seçimleri
          örneklerin %71,4’ünde bu etiketlerle aynıydı. Cümleye bakmadan her
          resimceye en sık anlamını veren basit yöntemde bu oran %67,8’dir.
        </p>
        <p>
          Bu oran, modelin yapay zekâ etiketleriyle uyumunu gösterir.
          Etiketlerin kendisi de hatalı olabileceği için doğruluk oranı olarak
          okunmamalıdır. Model gülme ve üzüntüyü iyi, alay, kutlama ve ricayı
          zayıf ayırt etmektedir.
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
