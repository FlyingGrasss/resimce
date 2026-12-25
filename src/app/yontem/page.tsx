import Link from "next/link";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Yöntem",
  description:
    "Resimce (emoji) içeren cümleleri düz Türkçeye çevirme projesinin sözlük verisi, planlanan modeli, puanları ve sınırları.",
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
        amaçlıyoruz. Proje sürmektedir ve henüz bir araştırma sonucumuz yoktur.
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

      <Section id="model" title="Planlanan model">
        <p>
          Projenin kendi modelini henüz eğitmedik. Çeviri sayfasında şu anda
          yalnızca Google Gemini’ye bağlanan bölüm çeviri yapmak üzere
          hazırlandı.
        </p>
        <p>
          Modelde iki yöntemi birlikte kullanmayı planlıyoruz. TF-IDF, bir
          cümledeki sözcüklere ne kadar ayırt edici olduklarına göre ağırlık
          verir. Lojistik regresyon ise bu ağırlıklara bakarak resimcenin olası
          anlamları arasından seçim yapar.
        </p>
        <p>
          Eğitim cümlelerinin anlam etiketleri bir yapay zekâ modeliyle
          hazırlanacak. Bu etiketler hatalı olabileceği için modeli, elle
          etiketleyeceğimiz ayrı bir test kümesiyle sınayacağız.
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
          henüz ölçmedik. Ölçülmemiş bir puan sıfır demek olmadığı için sitede
          “Henüz ölçülmedi” yazıyoruz.
        </p>
      </Section>

      <Section id="sinirlar" title="Sınırlar">
        <p>
          Lise öğrencileriyle öğretmenlerin ve velilerin resimceleri aynı
          biçimde anlayıp anlamadığını da merak ediyoruz. Ancak incelediğimiz
          açık veriler bu grupları karşılaştırmıyor.
        </p>
        <p>
          Bu sorunun yanıtı projenin kendi anketine bağlıdır. Anketin henüz bir
          sonucu yoktur, bu nedenle gruplar arasında bir fark olduğunu veya
          olmadığını söyleyemeyiz.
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
