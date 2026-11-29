# Context Window for Codex

Codex’te **Ayarlar → Hooks** bölümünde Context Window’un **SessionStart** kancasını bir kez inceleyip onaylayın. Sonraki oturumlarda panel, başlayan veya devam ettirilen ana sohbeti otomatik izler. Windows’ta Chrome veya Edge varsa panel adres çubuğu olmadan tek bir pencerede açılır. macOS ve Linux’ta servis otomatik başlar. Paneli [127.0.0.1:18948](http://127.0.0.1:18948/) adresinden açıp aynı sekmeyi kullanabilirsiniz.

Bir sohbeti sabitlemek için bağlantıya `?conversationId=<sohbet-kimliği>` ekleyin. Yakın oturumlar sekmesi 24 oturuma kadar listeler. Otomatik takibi kapatmak için Context Window kancasını Ayarlar → Hooks bölümünden devre dışı bırakın.

Panel Codex’in yerel oturum kayıtlarını kullanır. HTTP arayüzü yalnızca `127.0.0.1` adresine bağlanır. Panel oturum kimliği, model etiketi, zaman damgaları ve sayısal kullanım verisini gösterir. Sohbet metinleri ve araç girdileri HTTP yanıtlarına alınmaz. Son izlenen oturum kimliği Codex veri dizinindeki `context-window/focus` dosyasına yazılır.

Doluluk halkasındaki **ham doluluk**, son bağlam tokenlarının kayıtlı model limitine oranıdır. Codex’in kendi durum göstergesi farklı bir hesap kullanabilir. Ön bellek oranı girdi tokenlarına, oturum toplamları birikimli sayaçlara dayanır. Artımlı okuma, oturum dosyalarına yeni kayıtların sona eklendiği varsayımıyla çalışır.

## Elle çalıştırma

Node.js 20 veya üstüyle `node panel/start.mjs --open` çalıştırın. Windows’ta ayrı pencere açılır. Diğer sistemlerde bağlantı terminale yazılır. Sentetik demo için `node panel/demo.mjs` çalıştırın ve [127.0.0.1:18949](http://127.0.0.1:18949/) adresini açın.

Arayüz, Alperen Akın’ın [agy-context-window](https://github.com/alperen-akin/agy-context-window) v3.0.0 sürümünden (`ba2f57e`) uyarlanmıştır. Lisans bu pakette yer alır.
