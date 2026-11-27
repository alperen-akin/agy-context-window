# Context Window — Antigravity Plugin

AI Limits tarzı canlı bağlam penceresi (context window) izleyici eklentisi — **Google Antigravity** için.

## Özellikler

- **Canlı Doluluk Halkası:** Aktif Antigravity sohbetinin bağlam penceresi doluluk oranını, token kullanımını ve model limitini anlık gösterir.
- **Cache Hit & Tur Dökümü:** Prompt cache isabet oranı, timeline grafiği, Top Spikes ve tur bazlı token dağılımı.
- **Tüm Sohbetler Görünümü:** Antigravity içindeki tüm sohbetleri arama, filtreleme ve tek tıkla inceleme (aktif sohbet vurgusuyla).
- **Yan Panel + Tam Panel:** Sağ üst yan panel (`Context`) ve sol menü tam ekran görünümü (`Context Window`) desteği.
- **Otomatik Panel Kuralı:** Yeni etkileşimli sohbetlerin ilk yanıtında tek tıkla yan paneli açan `[Context](sidecar://context-window/context_window/)` bağlantısı.

## Kurulum

### Seçenek 1 — Doğrudan Antigravity eklenti klasörüne kopyalama

```bash
git clone https://github.com/alperenakin74-cyber/agy-context-window.git ~/.gemini/config/plugins/context-window
```

Windows (PowerShell):

```powershell
git clone https://github.com/alperenakin74-cyber/agy-context-window.git "$env:USERPROFILE\.gemini\config\plugins\context-window"
```

Ardından Antigravity'yi yeniden başlatın veya eklentiyi Plugins Manager üzerinden etkinleştirin.

## Sürüm Geçmişi

- **v2.1.0:** Yalnızca Antigravity sohbetlerine odaklanan sadeleştirilmiş sürüm (Codex oturum takibi kaldırıldı, aktif sekmede `#badge-all` otomatik yenilemesi eklendi).
