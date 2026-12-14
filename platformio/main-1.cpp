#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <WebServer.h>
#include <DNSServer.h>
#include <Preferences.h>
#include <SPI.h>
#include <MFRC522.h>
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
const char *AP_SSID = "ESP32";           // nama WiFi milik alat saat mode setup
const char *AP_PASS = "12345678";                // password AP (minimal 8 karakter) -> GANTI
const uint32_t PORTAL_TIMEOUT_MS = 180000;       // portal aktif 3 menit, lalu coba konek lagi
const uint32_t OFFLINE_PORTAL_AFTER_MS = 120000; // WiFi putus > 2 menit -> buka portal
// Opsional: UID kartu admin. Tap kartu ini = buka portal walau WiFi lama masih menyala.
// Kosongkan ("") untuk menonaktifkan. Contoh: "4B113454"
const char *CONFIG_CARD_UID = "";

// ====== PIN (ESP32 D1 R32) ======
#define SS_PIN 5      // D10
#define RST_PIN 27    // D6
#define BUZZER_PIN 25 // D3

// ====== NTP (UTC; server yang mengonversi ke zona lokal) ======
const char *NTP_SERVER_1 = "pool.ntp.org";
const char *NTP_SERVER_2 = "time.google.com";

MFRC522 rfid(SS_PIN, RST_PIN);
Preferences prefs;
WebServer web(80);
DNSServer dns;

String wifiSsid, wifiPass;
String netOptions; // hasil scan WiFi (daftar <option>)
bool portalHandlersSet = false;
uint32_t lastOnlineMs = 0;

// ---------- Buzzer ----------
void beep(uint16_t onMs)
{
  digitalWrite(BUZZER_PIN, HIGH);
  delay(onMs);
  digitalWrite(BUZZER_PIN, LOW);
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
  WiFi.disconnect(true);
  WiFi.mode(WIFI_AP_STA);
  WiFi.softAP(AP_SSID, AP_PASS);
  delay(200);
  Serial.print("Sambungkan HP ke WiFi '");
  Serial.print(AP_SSID);
  Serial.print("', lalu buka http://");
  Serial.println(WiFi.softAPIP());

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
// return true jika server merespons dan buzzer sudah dibunyikan
bool sendTap(const String &uid)
{
  char iso[32];
  if (!getIsoTime(iso, sizeof(iso)))
  {
    syncTime(5000);
    if (!getIsoTime(iso, sizeof(iso)))
    {
      Serial.println("Waktu belum tersinkron");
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
    return false;

  http.setTimeout(8000);
  http.addHeader("Content-Type", "application/json");

  int code = http.POST(payload);
  Serial.printf("HTTP code: %d\n", code);

  if (code <= 0)
  { // gagal koneksi / timeout
    http.end();
    return false;
  }

  String resp = http.getString();
  http.end();
  Serial.println(resp);

  JsonDocument res;
  DeserializationError err = deserializeJson(res, resp);
  if (err)
  {
    Serial.println("JSON response tidak valid");
    beep(1000);
    return true;
  }

  String buzzer = res["buzzer"] | "long_beep";
  playBuzzer(buzzer);
  return true;
}

void setup()
{
  Serial.begin(115200);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);

  SPI.begin(18, 19, 23, SS_PIN); // SCK, MISO, MOSI, SS (D13, D12, D11, D10)
  rfid.PCD_Init();
  delay(50);
  rfid.PCD_DumpVersionToSerial();

  loadWifiCreds();
  WiFi.setAutoReconnect(true);

  // Gagal konek -> buka portal setup; ulangi sampai berhasil terhubung
  bool online = connectWiFi();
  while (!online)
  {
    beepOffline();
    runConfigPortal(PORTAL_TIMEOUT_MS);
    online = connectWiFi(12000);
  }
  lastOnlineMs = millis();

  if (syncTime())
  {
    Serial.println("NTP OK");
    beep(100); // tanda siap
  }
  else
  {
    Serial.println("NTP gagal");
    beepOffline();
  }
}

void loop()
{
  // WiFi putus terlalu lama (mis. alat dipindah tempat) -> buka portal setup
  if (WiFi.status() == WL_CONNECTED)
  {
    lastOnlineMs = millis();
  }
  else if (millis() - lastOnlineMs > OFFLINE_PORTAL_AFTER_MS)
  {
    runConfigPortal(PORTAL_TIMEOUT_MS);
    connectWiFi(10000);
    lastOnlineMs = millis();
    return;
  }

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
    connectWiFi(10000);
    lastOnlineMs = millis();
    delay(1000);
    return;
  }

  // Proses ke server (1-3 detik); bunyi hasil menyusul setelahnya
  bool done = false;
  if (connectWiFi(8000))
  {
    done = sendTap(uid);
  }
  if (!done)
  {
    beepOffline();
  }

  delay(2000); // jeda sebelum kartu berikutnya
}
