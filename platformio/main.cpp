#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <Preferences.h>
#include <ArduinoOTA.h>
#include <SPI.h>
#include <MFRC522.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ST7735.h>
#include <ArduinoJson.h>
#include <time.h>

// ====== KONFIGURASI (ubah sesuai kebutuhan) ======
// WiFi bawaan: dipakai sampai Anda menyimpan WiFi baru lewat halaman setup.
const char *DEFAULT_WIFI_SSID = "Kanzarara";
const char *DEFAULT_WIFI_PASS = "KhanzaRara96";

// Lokal: http://IP_KOMPUTER:3000/api/attendance/tap
// Produksi: https://domain-anda.com/api/attendance/tap
const char *API_URL = "https://d-college.vercel.app/api/attendance/tap";
const char *DEVICE_KEY = "ganti-dengan-string-acak-panjang"; // sama dg DEVICE_SECRET_KEY

// ====== MODE SETUP WIFI ======
const char *AP_SSID = "ESP32";                   // nama WiFi milik alat saat mode setup
const char *AP_PASS = "12345678";                // password AP (minimal 8 karakter) -> GANTI
const uint32_t PORTAL_TIMEOUT_MS = 180000;       // portal aktif 3 menit, lalu coba konek lagi
const uint32_t OFFLINE_PORTAL_AFTER_MS = 120000; // WiFi putus > 2 menit -> buka portal
// Opsional: UID kartu admin. Tap kartu ini = buka portal walau WiFi lama masih menyala.
// Kosongkan ("") untuk menonaktifkan. Contoh: "4B113454"
const char *CONFIG_CARD_UID = "";

// ====== OTA (update firmware lewat WiFi, hanya di jaringan yang sama dengan komputer) ======
const char *OTA_HOSTNAME = "absensi-rfid";   // alamat: absensi-rfid.local
const char *OTA_PASS = "ganti-password-ota"; // GANTI. Harus sama dengan --auth di platformio.ini

// ====== PIN (ESP32 D1 R32) ======
// RC522
#define SS_PIN 5   // D10
#define RST_PIN 27 // D6
// Buzzer
#define BUZZER_PIN 13 // D3
// TFT 1.8" ST7735 (SCK=18 dan MOSI=23 dipakai bersama RC522)
#define TFT_CS 26  // D2
#define TFT_DC 17  // D4  (label modul: A0 / DC)
#define TFT_RST 16 // D5

// ====== TFT ======
#define TFT_TAB INITR_BLACKTAB        // jika tampilan bergeser/ada garis: coba INITR_GREENTAB atau INITR_REDTAB
#define TFT_ROTATION 0                // 0 = tegak 128x160, 1/3 = mendatar 160x128
#define TFT_INVERT 0                  // 1 jika warna terbalik (hitam jadi putih)
const bool TFT_SHOW_FULL_NAME = true; // false = tampilkan nama depan saja (privasi saat antre)
const long TZ_OFFSET_SEC = 7 * 3600;  // WIB. Samakan dengan TZ_OFFSET_MINUTES di server (WITA 8, WIT 9)

// ====== NTP (UTC; server yang mengonversi ke zona lokal) ======
const char *NTP_SERVER_1 = "pool.ntp.org";
const char *NTP_SERVER_2 = "time.google.com";

MFRC522 rfid(SS_PIN, RST_PIN);
Adafruit_ST7735 tft = Adafruit_ST7735(TFT_CS, TFT_DC, TFT_RST);
Preferences prefs;
WebServer web(80);
DNSServer dns;

String wifiSsid, wifiPass;
String netOptions; // hasil scan WiFi (daftar <option>)
bool portalHandlersSet = false;
uint32_t lastOnlineMs = 0;
bool otaReady = false;
int otaLastPct = -1;

// Hasil satu kali tap, dipakai untuk layar dan buzzer
struct TapResult
{
  bool ok = false;      // server mencatat absensi
  bool offline = false; // tidak bisa menghubungi server
  String uid, action, nama, shift, status, message;
  String buzzer = "long_beep";
};

// ---------- Warna (RGB565) ----------
constexpr uint16_t rgb565(uint8_t r, uint8_t g, uint8_t b)
{
  return ((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3);
}
const uint16_t COL_BG = 0x0000;
const uint16_t COL_WHITE = 0xFFFF;
const uint16_t COL_BLACK = 0x0000;
const uint16_t COL_HEAD = rgb565(30, 60, 140);
const uint16_t COL_OK = rgb565(0, 150, 60);
const uint16_t COL_WARN = rgb565(240, 170, 0);
const uint16_t COL_BAD = rgb565(200, 30, 30);
const uint16_t COL_DIM = rgb565(150, 150, 160);
const uint16_t COL_YEL = rgb565(255, 210, 60);
const uint16_t COL_GREEN_TXT = rgb565(80, 220, 120);
const uint16_t COL_RED_TXT = rgb565(255, 100, 100);

// ---------- Buzzer ----------
void beep(uint16_t onMs)
{
  const uint16_t halfPeriodUs = 185; // ~2,7 kHz. Coba 125 (4 kHz) atau 250 (2 kHz)
  uint32_t end = millis() + onMs;
  while (millis() < end)
  {
    digitalWrite(BUZZER_PIN, HIGH);
    delayMicroseconds(halfPeriodUs);
    digitalWrite(BUZZER_PIN, LOW);
    delayMicroseconds(halfPeriodUs);
  }
}

// Bunyi konfirmasi: kartu SUDAH terbaca, kartu boleh diangkat.
void beepRead()
{
  beep(50);
}

void beepOffline()
{
  for (int i = 0; i < 2; i++)
  {
    beep(150);
    delay(100);
  }
}

// Tanda masuk mode setup WiFi: 3x bunyi pendek
void beepPortal()
{
  for (int i = 0; i < 3; i++)
  {
    beep(100);
    delay(100);
  }
}

void playBuzzer(const String &type)
{
  if (type == "short_beep")
    beep(100);
  else if (type == "medium_beep")
    beep(400);
  else
    beep(1000); // long_beep / tak dikenal
}

// ---------- Kredensial WiFi (disimpan di flash, tahan restart) ----------
void loadWifiCreds()
{
  prefs.begin("wifi", true);
  wifiSsid = prefs.getString("ssid", DEFAULT_WIFI_SSID);
  wifiPass = prefs.getString("pass", DEFAULT_WIFI_PASS);
  prefs.end();
}

// ---------- WiFi ----------
bool connectWiFi(uint32_t timeoutMs = 15000)
{
  if (WiFi.status() == WL_CONNECTED)
    return true;
  WiFi.mode(WIFI_STA);
  WiFi.begin(wifiSsid.c_str(), wifiPass.length() ? wifiPass.c_str() : nullptr);
  Serial.print("Connecting WiFi: " + wifiSsid);
  uint32_t start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < timeoutMs)
  {
    delay(300);
    Serial.print(".");
  }
  Serial.println();
  if (WiFi.status() == WL_CONNECTED)
  {
    Serial.print("WiFi OK, IP: ");
    Serial.println(WiFi.localIP());
    return true;
  }
  Serial.println("WiFi gagal");
  return false;
}

// ---------- Waktu lokal (untuk tampilan) ----------
bool localTm(struct tm &t)
{
  time_t now = time(nullptr);
  if (now < 1700000000)
    return false;
  now += TZ_OFFSET_SEC;
  gmtime_r(&now, &t);
  return true;
}

String localHHMM()
{
  struct tm t;
  if (!localTm(t))
    return "";
  char b[8];
  snprintf(b, sizeof(b), "%02d:%02d", t.tm_hour, t.tm_min);
  return String(b);
}

// ---------- Helper TFT ----------
void printCentered(const String &s, int y, uint8_t size, uint16_t fg, uint16_t bg)
{
  tft.setTextSize(size);
  tft.setTextColor(fg, bg);
  int x = (tft.width() - (int)s.length() * 6 * size) / 2;
  if (x < 0)
    x = 0;
  tft.setCursor(x, y);
  tft.print(s);
}

// Teks per kata, rata tengah, maksimal maxLines baris. Mengembalikan y berikutnya.
int drawWrapped(String s, int y, uint8_t size, uint16_t fg, uint16_t bg, uint8_t maxLines)
{
  int maxCh = tft.width() / (6 * size);
  s.trim();
  uint8_t lines = 0;
  while (s.length() && lines < maxLines)
  {
    String line;
    if ((int)s.length() <= maxCh)
    {
      line = s;
      s = "";
    }
    else
    {
      int cut = s.lastIndexOf(' ', maxCh);
      if (cut <= 0)
        cut = maxCh;
      line = s.substring(0, cut);
      s = s.substring(cut);
      s.trim();
      if (lines == maxLines - 1 && s.length())
      { // baris terakhir, sisa teks dipotong
        int keep = maxCh - 2;
        if ((int)line.length() > keep)
          line = line.substring(0, keep);
        line += "..";
        s = "";
      }
    }
    printCentered(line, y, size, fg, bg);
    y += 8 * size + 2;
    lines++;
  }
  return y;
}

// Huruf besar (ukuran 2) bila muat satu baris, jika tidak ukuran kecil dengan pembungkusan
int drawFit(const String &s, int y, uint16_t fg, uint16_t bg, uint8_t maxLines)
{
  if ((int)s.length() <= tft.width() / 12)
  {
    printCentered(s, y, 2, fg, bg);
    return y + 18;
  }
  return drawWrapped(s, y, 1, fg, bg, maxLines);
}

void drawHeader(const char *title)
{
  tft.fillRect(0, 0, tft.width(), 18, COL_HEAD);
  printCentered(title, 5, 1, COL_WHITE, COL_HEAD);
}

String firstWord(const String &s)
{
  int i = s.indexOf(' ');
  return i > 0 ? s.substring(0, i) : s;
}

// Pesan server (Inggris) -> teks layar (Indonesia)
String rejectText(const String &m)
{
  if (m.indexOf("not found") >= 0 || m.indexOf("inactive") >= 0)
    return "Kartu tidak terdaftar atau nonaktif";
  if (m.indexOf("Outside") >= 0)
    return "Di luar jam absen";
  if (m.indexOf("already complete") >= 0)
    return "Absen hari ini sudah lengkap";
  if (m.indexOf("Double tap") >= 0)
    return "Tap terlalu cepat";
  if (m.indexOf("Unauthorized") >= 0)
    return "Kunci alat salah";
  if (m.indexOf("No shifts") >= 0)
    return "Shift belum diatur";
  if (m.indexOf("Server error") >= 0)
    return "Kesalahan server";
  return m.length() ? m : String("Terjadi kesalahan");
}

// ---------- Layar TFT ----------
void showStatus(const String &l1, const String &l2 = "", uint16_t color = COL_WHITE)
{
  tft.fillScreen(COL_BG);
  drawHeader("ABSENSI RFID");
  int y = tft.height() / 2 - 20;
  y = drawFit(l1, y, color, COL_BG, 2);
  if (l2.length())
    drawWrapped(l2, y + 6, 1, COL_DIM, COL_BG, 2);
}

void showProcessing()
{
  tft.fillScreen(COL_BG);
  drawHeader("ABSENSI RFID");
  int y = tft.height() / 2 - 24;
  printCentered("MEMPROSES", y, 2, COL_WHITE, COL_BG);
  printCentered("Kartu sudah terbaca", y + 26, 1, COL_DIM, COL_BG);
  printCentered("Silakan angkat kartu", y + 38, 1, COL_DIM, COL_BG);
}

void showPortalInfo()
{
  tft.fillScreen(COL_BG);
  drawHeader("SETUP WIFI");
  int y = 26;
  printCentered("1. Sambung HP ke", y, 1, COL_DIM, COL_BG);
  y += 12;
  y = drawFit(AP_SSID, y, COL_YEL, COL_BG, 2) + 4;
  printCentered("Password:", y, 1, COL_DIM, COL_BG);
  y += 12;
  y = drawFit(AP_PASS, y, COL_YEL, COL_BG, 2) + 6;
  printCentered("2. Buka browser:", y, 1, COL_DIM, COL_BG);
  y += 12;
  printCentered(WiFi.softAPIP().toString(), y, 1, COL_WHITE, COL_BG);
}

void showResult(const TapResult &r)
{
  const int H = tft.height();
  bool late = r.ok && r.status == "late";
  uint16_t bg = !r.ok ? COL_BAD : (late ? COL_WARN : COL_OK);
  uint16_t fg = late ? COL_BLACK : COL_WHITE;
  tft.fillScreen(bg);

  String title = r.offline ? "OFFLINE" : (!r.ok ? "DITOLAK" : (r.action == "checkout" ? "PULANG" : "MASUK"));
  printCentered(title, 14, 3, fg, bg);

  if (r.ok)
  {
    String sub = late ? (r.action == "checkout" ? "LEWAT BATAS" : "TERLAMBAT") : "TEPAT WAKTU";
    printCentered(sub, 46, 1, fg, bg);
    String nm = TFT_SHOW_FULL_NAME ? r.nama : firstWord(r.nama);
    int y = drawFit(nm, 66, fg, bg, 2) + 6;
    if (r.shift.length())
      drawWrapped(r.shift, y, 1, fg, bg, 1);
    String hm = localHHMM();
    if (hm.length())
      printCentered(hm, H - 26, 2, fg, bg);
  }
  else
  {
    String msg = r.offline ? r.message : rejectText(r.message);
    drawWrapped(msg, 56, 2, fg, bg, 3);
    if (!r.offline && r.uid.length())
      drawWrapped("UID " + r.uid, H - 24, 1, fg, bg, 2); // berguna saat mendaftarkan kartu baru
  }
}

// Layar siaga: jam + tanggal + status WiFi, hanya bagian yang berubah yang digambar ulang
int idleLastSec = -1, idleLastDay = -1, idleWifi = -1;

void updateIdle()
{
  static const char *HARI[] = {"Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"};
  static const char *BULAN[] = {"Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"};
  const int W = tft.width(), H = tft.height();
  struct tm t;
  bool ok = localTm(t);
  bool wifi = WiFi.status() == WL_CONNECTED;

  int sec = ok ? t.tm_sec : -2;
  if (sec != idleLastSec)
  {
    idleLastSec = sec;
    char b[12];
    if (ok)
      snprintf(b, sizeof(b), "%02d:%02d:%02d", t.tm_hour, t.tm_min, t.tm_sec);
    else
      strcpy(b, "--:--:--");
    printCentered(b, H * 30 / 100, 2, COL_WHITE, COL_BG);
  }

  int day = ok ? t.tm_yday + t.tm_year * 400 : -2;
  if (day != idleLastDay)
  {
    idleLastDay = day;
    char b[24];
    if (ok)
      snprintf(b, sizeof(b), "%s, %02d %s %d", HARI[t.tm_wday], t.tm_mday, BULAN[t.tm_mon], t.tm_year + 1900);
    else
      strcpy(b, "Menunggu waktu...");
    int y = H * 30 / 100 + 24;
    tft.fillRect(0, y, W, 10, COL_BG);
    printCentered(b, y, 1, COL_DIM, COL_BG);
  }

  if ((int)wifi != idleWifi)
  {
    idleWifi = (int)wifi;
    tft.fillRect(0, H - 16, W, 16, COL_BG);
    printCentered(wifi ? "WiFi: terhubung" : "WiFi: OFFLINE", H - 12, 1,
                  wifi ? COL_GREEN_TXT : COL_RED_TXT, COL_BG);
  }
}

void showIdle()
{
  const int H = tft.height();
  tft.fillScreen(COL_BG);
  drawHeader("ABSENSI RFID");
  printCentered("TEMPELKAN", H * 62 / 100, 2, COL_WHITE, COL_BG);
  printCentered("KARTU", H * 62 / 100 + 20, 2, COL_WHITE, COL_BG);
  idleLastSec = idleLastDay = idleWifi = -1;
  updateIdle();
}

// ---------- OTA ----------
const char *otaErrText(ota_error_t e)
{
  switch (e)
  {
  case OTA_AUTH_ERROR:
    return "Password OTA salah";
  case OTA_BEGIN_ERROR:
    return "Gagal memulai";
  case OTA_CONNECT_ERROR:
    return "Gagal terhubung";
  case OTA_RECEIVE_ERROR:
    return "Gagal menerima data";
  case OTA_END_ERROR:
    return "Gagal menyelesaikan";
  default:
    return "Error tidak dikenal";
  }
}

void startOta()
{
  ArduinoOTA.setHostname(OTA_HOSTNAME);
  if (strlen(OTA_PASS) > 0)
    ArduinoOTA.setPassword(OTA_PASS);

  ArduinoOTA.onStart([]()
                     {
    Serial.println("OTA mulai");
    otaLastPct = -1;
    showStatus("UPDATE", "Jangan matikan alat", COL_YEL); });

  ArduinoOTA.onProgress([](unsigned int done, unsigned int total)
                        {
    int pct = total ? (int)((uint64_t)done * 100 / total) : 0;
    if (pct == otaLastPct)
      return; // gambar ulang hanya saat persen berubah
    otaLastPct = pct;
    const int W = tft.width(), H = tft.height();
    const int bx = 8, by = H / 2 + 24, bw = W - 16, bh = 12;
    tft.drawRect(bx, by, bw, bh, COL_WHITE);
    tft.fillRect(bx + 2, by + 2, (bw - 4) * pct / 100, bh - 4, COL_GREEN_TXT);
    char b[8];
    snprintf(b, sizeof(b), "%d%%", pct);
    tft.fillRect(0, by + bh + 6, W, 18, COL_BG);
    printCentered(b, by + bh + 8, 2, COL_WHITE, COL_BG); });

  ArduinoOTA.onEnd([]()
                   {
    Serial.println("OTA selesai");
    showStatus("Selesai", "Restart...", COL_GREEN_TXT); });

  ArduinoOTA.onError([](ota_error_t e)
                     {
    Serial.printf("OTA error [%u]: %s\n", (unsigned)e, otaErrText(e));
    showStatus("Update gagal", otaErrText(e), COL_RED_TXT);
    beep(1000);
    delay(2500);
    showIdle(); });

  ArduinoOTA.begin();
  otaReady = true;
  Serial.printf("OTA siap: %s.local / %s\n", OTA_HOSTNAME, WiFi.localIP().toString().c_str());
}

// ---------- Halaman setup WiFi (portal lokal) ----------
String htmlEscape(const String &s)
{
  String o;
  o.reserve(s.length() + 8);
  for (size_t i = 0; i < s.length(); i++)
  {
    char c = s[i];
    if (c == '&')
      o += "&amp;";
    else if (c == '<')
      o += "&lt;";
    else if (c == '>')
      o += "&gt;";
    else if (c == '"')
      o += "&quot;";
    else if (c == '\'')
      o += "&#39;";
    else
      o += c;
  }
  return o;
}

String pageWrap(const String &body)
{
  String h;
  h.reserve(body.length() + 900);
  h += F("<!DOCTYPE html><html lang='id'><head><meta charset='utf-8'>"
         "<meta name='viewport' content='width=device-width,initial-scale=1'>"
         "<title>Setup WiFi Absensi</title><style>"
         "body{margin:0;background:#0b0b0d;color:#f5f5f6;font:16px/1.5 system-ui,sans-serif}"
         ".c{max-width:420px;margin:0 auto;padding:24px 16px}"
         "h1{font-size:22px;margin:0 0 12px}"
         "label{display:block;margin:14px 0 6px;color:#9a9aa3;font-size:14px}"
         "input{width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid #333;background:#000;color:#fff;font:inherit}"
         "button{width:100%;margin-top:18px;padding:13px;border:0;border-radius:10px;background:#fff;color:#000;font:600 16px system-ui,sans-serif}"
         "a{color:#8ab4ff}small{color:#9a9aa3}.k{padding:10px 12px;border:1px solid #333;border-radius:10px;margin-bottom:8px}"
         "</style></head><body><div class='c'>");
  h += body;
  h += F("</div></body></html>");
  return h;
}

void scanNetworks()
{
  netOptions = "";
  int n = WiFi.scanNetworks();
  if (n <= 0)
    return;
  int shown = 0;
  String seen = "|";
  for (int i = 0; i < n && shown < 15; i++)
  {
    String s = WiFi.SSID(i);
    if (s.length() == 0 || seen.indexOf("|" + s + "|") >= 0)
      continue;
    seen += s + "|";
    netOptions += "<option value=\"" + htmlEscape(s) + "\">" + String(WiFi.RSSI(i)) + " dBm</option>";
    shown++;
  }
  WiFi.scanDelete();
}

void handleRoot()
{
  if (web.hasArg("rescan"))
    scanNetworks();
  String b;
  b += "<h1>Setup WiFi Absensi</h1>";
  b += "<div class='k'><small>WiFi tersimpan saat ini</small><br><b>" + htmlEscape(wifiSsid) + "</b></div>";
  b += "<form method='POST' action='/save'>";
  b += "<label for='s'>Nama WiFi (SSID)</label>";
  b += "<input id='s' name='ssid' list='nets' maxlength='32' required autocomplete='off' autocapitalize='off' placeholder='Pilih atau ketik nama WiFi'>";
  b += "<datalist id='nets'>" + netOptions + "</datalist>";
  b += "<label for='p'>Password</label>";
  b += "<input id='p' name='pass' type='password' maxlength='63' autocomplete='off' placeholder='Kosongkan bila WiFi tanpa password'>";
  b += "<label style='display:flex;gap:8px;align-items:center'><input type='checkbox' style='width:auto' onclick=\"document.getElementById('p').type=this.checked?'text':'password'\"> Tampilkan password</label>";
  b += "<button type='submit'>Simpan &amp; Hubungkan</button></form>";
  b += "<p><a href='/?rescan=1'>Pindai ulang WiFi</a></p>";
  b += "<p><small>Setelah disimpan, alat restart dan mencoba terhubung. Jika gagal, halaman setup ini muncul lagi.</small></p>";
  web.send(200, "text/html; charset=utf-8", pageWrap(b));
}

void handleSave()
{
  String ssid = web.arg("ssid");
  ssid.trim();
  String pass = web.arg("pass");
  bool bad = ssid.length() < 1 || ssid.length() > 32 ||
             (pass.length() > 0 && (pass.length() < 8 || pass.length() > 63));
  if (bad)
  {
    web.send(400, "text/html; charset=utf-8",
             pageWrap("<h1>Gagal</h1><p>Nama WiFi harus 1-32 karakter. Password dikosongkan (WiFi terbuka) atau 8-63 karakter.</p><p><a href='/'>Kembali</a></p>"));
    return;
  }
  prefs.begin("wifi", false);
  prefs.putString("ssid", ssid);
  prefs.putString("pass", pass);
  prefs.end();
  web.send(200, "text/html; charset=utf-8",
           pageWrap("<h1>Tersimpan</h1><p>Alat akan restart dan mencoba terhubung ke <b>" + htmlEscape(ssid) +
                    "</b>. Anda boleh menutup halaman ini.</p>"));
  showStatus("Tersimpan", "Restart...", COL_GREEN_TXT);
  delay(1500);
  ESP.restart();
}

void handleRedirect()
{
  web.sendHeader("Location", "http://" + WiFi.softAPIP().toString() + "/", true);
  web.send(302, "text/plain", "");
}

// Buka WiFi milik alat (AP) + halaman setup di http://192.168.4.1
void runConfigPortal(uint32_t timeoutMs)
{
  Serial.println("== Mode setup WiFi ==");
  if (otaReady)
  { // mDNS/OTA ikut mati saat WiFi diputus; dihidupkan lagi otomatis setelah konek
    ArduinoOTA.end();
    otaReady = false;
  }
  WiFi.disconnect(true);
  WiFi.mode(WIFI_AP_STA);
  WiFi.softAP(AP_SSID, AP_PASS);
  delay(200);
  Serial.print("Sambungkan HP ke WiFi '");
  Serial.print(AP_SSID);
  Serial.print("', lalu buka http://");
  Serial.println(WiFi.softAPIP());
  showPortalInfo();

  scanNetworks();
  dns.start(53, "*", WiFi.softAPIP()); // captive portal: semua alamat diarahkan ke alat

  if (!portalHandlersSet)
  {
    web.on("/", HTTP_GET, handleRoot);
    web.on("/save", HTTP_POST, handleSave);
    web.onNotFound(handleRedirect);
    portalHandlersSet = true;
  }
  web.begin();
  beepPortal();

  uint32_t start = millis();
  while (millis() - start < timeoutMs)
  {
    dns.processNextRequest();
    web.handleClient();
    delay(2);
  }

  web.stop();
  dns.stop();
  WiFi.softAPdisconnect(true);
  WiFi.mode(WIFI_STA);
  Serial.println("== Mode setup WiFi selesai ==");
}

// ---------- NTP ----------
bool syncTime(uint32_t timeoutMs = 15000)
{
  configTime(0, 0, NTP_SERVER_1, NTP_SERVER_2); // UTC
  Serial.print("Sinkronisasi NTP");
  uint32_t start = millis();
  time_t now = time(nullptr);
  while (now < 1700000000 && millis() - start < timeoutMs)
  { // sebelum ~Nov 2023 = belum sync
    delay(300);
    Serial.print(".");
    now = time(nullptr);
  }
  Serial.println();
  return now >= 1700000000;
}

// Format ISO 8601 UTC, contoh: 2026-12-07T01:30:00Z
bool getIsoTime(char *out, size_t len)
{
  time_t now = time(nullptr);
  if (now < 1700000000)
    return false;
  struct tm t;
  gmtime_r(&now, &t);
  strftime(out, len, "%Y-%m-%dT%H:%M:%SZ", &t);
  return true;
}

// ---------- UID -> HEX string ----------
String uidToHex(const MFRC522::Uid &uid)
{
  String s;
  for (byte i = 0; i < uid.size; i++)
  {
    if (uid.uidByte[i] < 0x10)
      s += "0";
    s += String(uid.uidByte[i], HEX);
  }
  s.toUpperCase();
  return s;
}

// ---------- Kirim ke server ----------
// return true jika server merespons (isi hasil ada di res); false jika gagal terhubung
bool sendTap(const String &uid, TapResult &res)
{
  char iso[32];
  if (!getIsoTime(iso, sizeof(iso)))
  {
    syncTime(5000);
    if (!getIsoTime(iso, sizeof(iso)))
    {
      Serial.println("Waktu belum tersinkron");
      res.message = "Waktu belum sinkron";
      return false;
    }
  }

  JsonDocument req;
  req["device_key"] = DEVICE_KEY;
  req["rfid_uid"] = uid;
  req["tapped_at"] = iso;
  String payload;
  serializeJson(req, payload);

  HTTPClient http;
  WiFiClientSecure secureClient;
  WiFiClient plainClient;

  bool ok;
  if (String(API_URL).startsWith("https://"))
  {
    secureClient.setInsecure(); // untuk produksi: ganti dengan setCACert(...)
    ok = http.begin(secureClient, API_URL);
  }
  else
  {
    ok = http.begin(plainClient, API_URL);
  }
  if (!ok)
  {
    res.message = "Gagal membuka koneksi";
    return false;
  }

  http.setTimeout(8000);
  http.addHeader("Content-Type", "application/json");

  int code = http.POST(payload);
  Serial.printf("HTTP code: %d\n", code);

  if (code <= 0)
  { // gagal koneksi / timeout
    http.end();
    res.message = "Server tidak merespons";
    return false;
  }

  String resp = http.getString();
  http.end();
  Serial.println(resp);

  JsonDocument doc;
  DeserializationError err = deserializeJson(doc, resp);
  if (err)
  {
    Serial.println("JSON response tidak valid");
    res.message = "Respons tidak valid";
    res.buzzer = "long_beep";
    return true;
  }

  res.action = doc["action"] | "";
  res.nama = doc["nama"] | "";
  res.shift = doc["shift"] | "";
  res.status = doc["status"] | "";
  res.message = doc["message"] | "";
  res.buzzer = doc["buzzer"] | "long_beep";
  res.ok = res.action.length() > 0; // hanya check-in/out yang punya field "action"
  return true;
}

void setup()
{
  Serial.begin(115200);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);

  // Pastikan kedua chip-select tinggi sebelum SPI dipakai, supaya tidak saling menangkap data
  pinMode(SS_PIN, OUTPUT);
  digitalWrite(SS_PIN, HIGH);
  pinMode(TFT_CS, OUTPUT);
  digitalWrite(TFT_CS, HIGH);

  SPI.begin(18, 19, 23, SS_PIN); // SCK, MISO, MOSI, SS (D13, D12, D11, D10)

  tft.initR(TFT_TAB);
  tft.setRotation(TFT_ROTATION);
  tft.setTextWrap(false);
  if (TFT_INVERT)
    tft.invertDisplay(true);
  showStatus("Memulai...");

  rfid.PCD_Init();
  delay(50);
  rfid.PCD_DumpVersionToSerial();

  loadWifiCreds();
  WiFi.setAutoReconnect(true);

  // Gagal konek -> buka portal setup; ulangi sampai berhasil terhubung
  showStatus("Menghubungkan WiFi", wifiSsid);
  bool online = connectWiFi();
  while (!online)
  {
    showStatus("WiFi gagal", "Membuka mode setup", COL_RED_TXT);
    beepOffline();
    runConfigPortal(PORTAL_TIMEOUT_MS);
    showStatus("Menghubungkan WiFi", wifiSsid);
    online = connectWiFi(12000);
  }
  lastOnlineMs = millis();

  showStatus("Sinkron waktu", "NTP...");
  if (syncTime())
  {
    Serial.println("NTP OK");
    showStatus("Siap", "IP " + WiFi.localIP().toString(), COL_GREEN_TXT);
    beep(100); // tanda siap
    delay(700);
  }
  else
  {
    Serial.println("NTP gagal");
    showStatus("NTP gagal", "Waktu belum sinkron", COL_RED_TXT);
    beepOffline();
    delay(1200);
  }
  showIdle();
}

void loop()
{
  // WiFi putus terlalu lama (mis. alat dipindah tempat) -> buka portal setup
  if (WiFi.status() == WL_CONNECTED)
  {
    lastOnlineMs = millis();
    if (!otaReady)
      startOta(); // dijalankan setelah (re)konek WiFi
    ArduinoOTA.handle();
  }
  else
  {
    if (otaReady)
    {
      ArduinoOTA.end();
      otaReady = false;
    }
    if (millis() - lastOnlineMs > OFFLINE_PORTAL_AFTER_MS)
    {
      runConfigPortal(PORTAL_TIMEOUT_MS);
      showStatus("Menghubungkan WiFi", wifiSsid);
      connectWiFi(10000);
      lastOnlineMs = millis();
      showIdle();
      return;
    }
  }

  updateIdle(); // jam berjalan di layar siaga

  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial())
  {
    delay(30);
    return;
  }

  // UID sudah terbaca: salin, lepas kartu dari reader, lalu bunyi konfirmasi
  String uid = uidToHex(rfid.uid);
  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();
  beepRead(); // kartu boleh langsung diangkat
  Serial.println("UID: " + uid);

  // Kartu admin: buka portal setup WiFi (tidak dikirim ke server)
  if (strlen(CONFIG_CARD_UID) > 0 && uid.equalsIgnoreCase(CONFIG_CARD_UID))
  {
    runConfigPortal(PORTAL_TIMEOUT_MS);
    showStatus("Menghubungkan WiFi", wifiSsid);
    connectWiFi(10000);
    lastOnlineMs = millis();
    showIdle();
    delay(1000);
    return;
  }

  // Proses ke server (1-3 detik); layar "Memproses", lalu hasil + bunyi menyusul
  TapResult res;
  res.uid = uid;
  showProcessing();

  bool done = false;
  if (connectWiFi(8000))
  {
    done = sendTap(uid, res);
  }
  else
  {
    res.message = "WiFi terputus";
  }

  if (done)
  {
    showResult(res);
    playBuzzer(res.buzzer);
  }
  else
  {
    res.offline = true;
    if (!res.message.length())
      res.message = "Tidak terhubung";
    showResult(res);
    beepOffline();
  }

  delay(2000); // hasil tampil sebentar sebelum kartu berikutnya
  showIdle();
}
