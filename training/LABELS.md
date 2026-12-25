# Etiketleme kılavuzu (senses-1)

Her satırda ⟦ ⟧ içine alınmış **tek** resimcenin o metindeki anlamını seçin. Örneklerin hepsi uydurmadır.
Makinenin okuduğu sürüm `senses.json` dosyasıdır; biri değişirse diğeri de değişmelidir.

| Etiket | Anlam | Tanım | Örnek | Sınır kuralı |
| --- | --- | --- | --- | --- |
| `sevgi` | Sevgi / beğeni | Kişiye, canlıya veya şeye sevgi, şefkat, hayranlık ya da özlem | Canım anneannem, seni çok özledim ❤️ | İyiliğe karşılıksa `tesekkur`; yalnızca fikre katılmaysa `onay` |
| `tesekkur` | Teşekkür | Yapılan iyiliğe veya güzel söze minnet | Notları paylaştığın için sağ ol 🙏 | İyilik henüz yapılmadı ve isteniyorsa `rica_dua` |
| `mizah` | Mizah / gülme | Komik bulma, şaka, kendine gülme; küçümseme yok | Çorabımı buzdolabında buldum 😂 | Bir hedef küçümseniyorsa `alay` |
| `alay` | Alay / iğneleme | Küçümseme, laf sokma, söylenenin tersini kastetme | Üç saat geç geldin, ne kadar da dakiksin 👏 | Hedef yoksa veya şaka dostçaysa `mizah`; açık kızgınlıksa `ofke` |
| `uzuntu` | Üzüntü | Keder, hayal kırıklığı, pişmanlık, yorgunluk, acı | Kedimiz dün gece kayboldu 😢 | Suçlayan kızgınlıksa `ofke`; gülmekten ağlamaysa `mizah` |
| `ofke` | Öfke | Kızgınlık, isyan, tiksinti, sert şikâyet | Yine aynı yerden su sızıyor, yeter artık 😡 | Kızgınlık ters övgüyle veya gülmeyle örtülüyse `alay` |
| `onay` | Onay / destek | Katılma, takdir, cesaret verme, yanında olma | Çok doğru söyledin, aynen devam 👍 | Başarı veya özel gün sevinciyse `kutlama` |
| `kutlama` | Sevinç / kutlama | Mutluluk, neşe, başarı, özel gün, iyi dilek | Doğum günün kutlu olsun 🎉 | Belirli birine duyulan sevgiyse `sevgi`; komiklikse `mizah` |
| `rica_dua` | Rica / dua | İsteme, yalvarma, dua, umma | Ne olur yarın yağmur yağmasın 🙏 | İstek yerine gelmiş ve minnet varsa `tesekkur` |
| `saskinlik` | Şaşkınlık / merak | Şaşırma, inanamama, kararsızlık, merak | Bu bina bir haftada mı bitti 😳 | Şaşırma yapmacık ve küçümseyiciyse `alay` |
| `nesne` | Nesne / düz anlam | Çizilen şeyin kendisi, yer, takım, ülke, işaret, yön | Yarın denize gidiyoruz 🏖️ | Mecazla duygu anlatıyorsa o duygunun etiketi |
| `belirsiz` | Belirsiz | Metin yetmiyor veya iki anlam eşit olası | tamam 🙃 | Bir anlam daha olasıysa kullanılmaz |

## Elle etiketleme

1. `gold/gold_blank.csv` dosyasını Excel ile açın. Birinci öğrenci yalnızca `etiketleyen_1`, ikinci öğrenci yalnızca
   `etiketleyen_2` sütununu doldurur. Etiketi ilk sütundaki gibi küçük harfle yazın (`rica_dua`).
2. Birbirinizin etiketine bakmayın, satırlar bitmeden konuşmayın. Yapay zekâya sormayın.
3. Önce metni resimce yokmuş gibi okuyun, sonra resimcenin ne eklediğini düşünün. Resimcenin alışılmış anlamı değil,
   yazanın bu metindeki niyeti önemlidir.
4. Aynı resimce art arda yazılmışsa (😂😂😂) işaretli olan hepsini temsil eder.
5. Dosyayı "CSV UTF-8" olarak kaydedin; `id` sütununu değiştirmeyin.
6. Rahatsız edici veya kişisel bilgi içeren bir metin görürseniz boş bırakın ve öğretmeninize bildirin.
