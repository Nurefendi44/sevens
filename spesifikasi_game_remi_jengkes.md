# Game Design & Technical Specification: Remi Jengkes

Dokumentasi ini berisi spesifikasi aturan main (*game rules*), struktur data (*state*), logika validasi, dan perhitungan skor untuk permainan kartu **Remi Jengkes**. Dokumen ini dirancang sebagai referensi implementasi *game engine* dan antarmuka pengguna (UI).

## 1. Gambaran Umum & Setup Permainan

* **Jumlah Pemain & Konfigurasi Dek:**
  * **Mode Single Deck (2–4 Pemain):** Menggunakan **1 dek** kartu remi standar (52 kartu) + **1 kartu Joker** (total **53 kartu**).
  * **Mode Double Deck ($\ge 5$ Pemain):** Jika jumlah pemain **minimal 5 orang atau lebih** ($N \ge 5$), permainan otomatis menggunakan **2 dek** kartu remi standar (104 kartu) + **2 kartu Joker** (total **106 kartu**).
* **Aturan Pengocokan:** Kartu Joker diambil secara acak, lalu diselipkan kembali ke posisi acak di dalam keseluruhan dek sebelum pembagian kartu.
* **Pembagian Awal:** Setiap pemain dibagikan **7 kartu** tertutup. Sisa kartu diletakkan tertutup sebagai **Dek Utama (*Draw Pile*)**, dan 1 kartu teratas dibuka sebagai awal **Tumpukan Buangan (*Discard Pile*)** (atau pemain pertama langsung memulai fase ambil kartu).
* **Tujuan Permainan:** Menjadi pemain pertama yang menghabiskan seluruh kartu di tangan dengan cara merangkainya menjadi kombinasi sah (**Tutup**) serta mengumpulkan poin tertinggi dari rangkaian dan bonus **Pentung**.

## 2. Kasta Kartu & Nilai Dasar

Kartu dalam Remi Jengkes dibagi menjadi **3 kasta terpisah** ditambah **Joker**. Kasta yang berbeda **tidak dapat digabungkan** dalam satu rangkaian (misalnya `10-J-Q` dan `Q-K-A` adalah **tidak sah**).

| Kasta Kartu | Anggota Kartu | Nilai Dasar Poin | Nilai Penalti/Bonus Pentung (`10x`) | 
| ----- | ----- | ----- | ----- | 
| **Angka (`NUMBER`)** | `2`, `3`, `4`, `5`, `6`, `7`, `8`, `9`, `10` | **5 poin** | **50 poin** | 
| **Court (`COURT`)** | `J`, `Q`, `K` | **10 poin** | **100 poin** | 
| **As (`ACE`)** | `A` | **15 poin** | **150 poin** | 
| **Wildcard (`JOKER`)** | `Joker` | **25 poin** | **250 poin** | 

## 3. Aturan Rangkaian Sah (*Melds*)

Setiap rangkaian yang diturunkan ke meja wajib terdiri dari **minimal 3 kartu** dan mematuhi aturan kasta masing-masing:

1. **Rangkaian Angka (`NUMBER`):**
   * Wajib berupa **Straight Flush** (angka berurutan dengan **kembang/suit yang sama**).
   * Contoh sah: `4♠ 5♠ 6♠` atau `7♥ 8♥ 9♥ 10♥`.
   * Contoh tidak sah: `9♠ 10♠ J♠` (lintas kasta) atau `4♠ 5♥ 6♠` (beda kembang).

2. **Rangkaian Court (`COURT`):**
   * Wajib berupa **Straight Flush** `J - Q - K` dengan **kembang/suit yang sama** (maksimal 3 kartu).
   * Contoh sah: `J♦ Q♦ K♦`.

3. **Rangkaian As (`ACE`):**
   * Wajib berupa **Set / *Of a Kind*** yang seluruhnya terdiri dari kartu **As** (minimal 3 kartu).
   * **Single Deck:** Maksimal 4 kartu As dengan kembang berbeda (`A♠ A♥ A♦ A♣`).
   * **Double Deck ($\ge 5$ Pemain):** Karena terdapat 2 dek, kartu As kembar kembang dari dek berbeda diperbolehkan dalam rangkaian yang sama (maksimal hingga 8 kartu As, atau dipecah menjadi rangkaian terpisah minimal 3 kartu).

4. **Peran Kartu Joker (`JOKER`):**
   * Berfungsi sebagai *wildcard* bebas untuk menggantikan kartu apa saja di dalam salah satu dari 3 kasta di atas.
   * Tidak boleh membuat rangkaian yang seluruhnya berisi Joker, dan tidak boleh melampaui batas angka kasta (misal `9♠ 10♠ [Joker]` tidak sah karena di atas `10` bukan lagi kasta Angka).
   * Contoh sah: `5♣ [Joker] 7♣`, `J♥ [Joker] K♥`, atau `A♠ A♣ [Joker]`.

## 4. Alur Giliran (*Turn Loop*) & Aturan Ambil Buangan

Setiap giliran pemain terdiri dari 2 fase: **Fase Ambil (`DRAW`)** dan **Fase Rangkai & Buang (`MELD_AND_DISCARD`)**.

### A. Mengambil dari Dek Utama (`Draw Pile`)

* Pemain mengambil **1 kartu teratas** dari dek tertutup.
* Pemain **bebas** memilih apakah ingin menurunkan rangkaian yang sudah jadi atau langsung membuang 1 kartu ke tumpukan buangan untuk mengakhiri giliran.

### B. Mengambil dari Tumpukan Buangan (`Discard Pile`)

* **Batas Maksimal Pengambilan:** Maksimal **`N - 1` kartu teratas** (misal: jika **4 pemain**, maksimal mengambil **3 kartu teratas**; jika **6 pemain** pada mode Double Deck, maksimal mengambil **5 kartu teratas**).
* **Kewajiban Menurunkan Rangkaian:** Seluruh kartu yang terambil dari tumpukan buangan **wajib langsung diturunkan menjadi rangkaian sah** pada giliran yang sama.
* **Aturan Ekspansi Panjang Rangkaian (Hukuman Rangkaian Beruntun):**
  * Jika mengambil **1 kartu** dari buangan → wajib menurunkan minimal **1 rangkaian (3 kartu)**.
  * Jika di dalam tumpukan buangan yang terambil terdapat **2 kartu yang saling berkaitan / serangkaian** (misal mengambil `5♥` dan `6♥`) → pemain wajib menjadikannya rangkaian dengan total panjang minimal **4 kartu** (misal `5♥ 6♥ 7♥ 8♥`).
  * Jika di dalam tumpukan buangan yang terambil terdapat **3 kartu yang saling berkaitan / serangkaian** → pemain wajib menjadikannya rangkaian dengan total panjang minimal **6 kartu** (misal `4♥ 5♥ 6♥ 7♥ 8♥ 9♥`, atau dipecah menjadi kombinasi rangkaian sah yang total panjangnya minimal 6 kartu).
  * Secara umum, jika terdapat $k \ge 2$ kartu yang saling berkaitan di dalam tumpukan buangan yang terambil, total panjang rangkaian yang dibentuk dari kelompok kartu tersebut minimal **$2k$ kartu**.

## 5. Akhir Ronde & Mekanik "Pentung"

Ronde langsung berakhir (**Tutup**) ketika seorang pemain berhasil menurunkan seluruh kartunya menjadi rangkaian sah di meja (sisa kartu di tangan = `0`, atau menutup dengan membuang kartu terakhir).

### A. Perhitungan Skor Dasar (Semua Pemain)

$$
\text{Skor Ronde} = \sum (\text{Nilai Kartu di Rangkaian Meja}) - \sum (\text{Nilai Kartu Sisa di Tangan}) + \Delta_{\text{Pentung}}
$$

* Setiap kartu yang sudah turun di meja menambah poin sesuai nilai dasarnya (`5`, `10`, `15`, atau `25`).
* Setiap kartu yang masih tersisa di tangan pemain lain saat ronde berakhir mengurangi poin sesuai nilai dasarnya (termasuk **Joker di tangan = `-25 poin`**).

### B. Kondisi & Penalti "Pentung"

**Pentung** terjadi apabila:

1. **Pemain A** membuang sebuah kartu ke tumpukan buangan.
2. Pada giliran berikutnya, **Pemain B** mengambil kartu buangan tersebut dan **langsung menutup permainan** pada giliran itu juga.

**Dampak Skor Pentung:**

* **Pemain A (Pembuang Umpan):** Terkena penalti pengurangan skor sebesar `10x` nilai dasar kartu umpan.
* **Pemain B (Penutup):** Mendapatkan bonus penambahan skor dengan nominal yang sama (di luar poin rangkaian mejanya).

| Kartu Buangan Penutup | Penalti Pembuang (Pemain A) | Bonus Penutup (Pemain B) | 
| ----- | ----- | ----- | 
| **Angka (`2`–`10`)** | `-50` | `+50` | 
| **Court (`J`, `Q`, `K`)** | `-100` | `+100` | 
| **As (`A`)** | `-150` | `+150` | 
| **Joker** | `-250` | `+250` | 

*(Catatan: Jika pemain mengambil lebih dari 1 kartu buangan lalu menutup, penalti pentung dikenakan kepada pembuang kartu bernilai pentung tertinggi yang ikut dirangkai untuk menutup).*

## 6. Spesifikasi Arsitektur & State (TypeScript Reference)

Untuk memudahkan implementasi pada *frontend* maupun *backend* (seperti React/Next.js + WebSocket/Multiplayer), gunakan struktur *state* dan kontrak fungsi berikut:

### Core Data Models

```typescript
export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type Rank =
  | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10'
  | 'J' | 'Q' | 'K' | 'A' | 'JOKER';

export type CardTier = 'NUMBER' | 'COURT' | 'ACE' | 'JOKER';

export interface Card {
  id: string; // Gunakan prefix deck (misal: "D1_5_hearts", "D2_5_hearts", "D1_JOKER") agar unik pada mode Double Deck
  deckIndex: 1 | 2;
  suit: Suit | null;
  rank: Rank;
  isJoker: boolean;
}

export interface Meld {
  id: string;
  tier: Exclude<CardTier, 'JOKER'>;
  cards: Card[];
}

export interface DiscardEntry {
  card: Card;
  discardedByPlayerId: string;
  turnNumber: number;
}

export interface PlayerState {
  id: string;
  name: string;
  hand: Card[];
  melds: Meld[];
  totalScore: number;
}

export interface PendingDiscardRule {
  takenCards: DiscardEntry[];
  requiredMinimumMelds: {
    groupCards: Card[];
    requiredLength: number;
  }[];
}

export interface JengkesGameState {
  roundNumber: number;
  deckCount: 1 | 2; // Otomatis 2 jika players.length >= 5
  players: PlayerState[];
  currentTurnIndex: number;
  turnPhase: 'DRAW' | 'MELD_AND_DISCARD' | 'ROUND_OVER';
  deck: Card[];
  discardPile: DiscardEntry[];
  pendingDiscardRule: PendingDiscardRule | null;
  roundSummary: RoundScoreSummary | null;
}
```

### Checklist Validasi Engine & UI/UX

1. **Deck Builder (`createShuffledJengkesDeck`):**
   * Tentukan `deckCount = playerCount >= 5 ? 2 : 1`.
   * Generate `52 * deckCount` kartu standar + `1 * deckCount` kartu Joker dengan ID unik per dek (`D1_...` dan `D2_...`), lalu acak menggunakan *Fisher-Yates Shuffle*.
2. **Meld Validator (`validateJengkesMeld`):**
   * Tolak jika `cards.length < 3`.
   * Tolak jika `nonJokers` memiliki lebih dari 1 `CardTier`.
   * Untuk `ACE`: cek maksimal `4 * deckCount` kartu; jika `deckCount === 1`, tolak jika ada `suit` duplikat.
   * Untuk `NUMBER` & `COURT`: cek `suit` identik, tidak boleh ada `rank` duplikat dalam 1 straight flush, hitung selisih (*gap*), pastikan `internalGaps <= jokerCount`, dan pastikan sisa Joker di ujung tidak melewati batas atas/bawah kasta (`2..10` atau `11..13`).
3. **Discard Take Handler (`drawFromDiscardPile`):**
   * Batasi pilihan pengambilan di UI maksimal `players.length - 1` kartu teratas dari tumpukan buangan.
   * Tampilkan indikator visual/badge pada kartu yang wajib diturunkan (`pendingDiscardRule`) agar pemain tahu kartu mana saja yang harus dirangkai sebelum tombol **Buang Kartu** aktif.
4. **UI/UX Highlight:**
   * Tampilkan badge indikator **"Double Deck (2 Dek)"** otomatis di lobby/meja ketika jumlah pemain mencapai 5 orang atau lebih.
   * Berikan peringatan visual (*warning badge*) saat pemain hendak membuang kartu bernilai tinggi (`As` atau `Joker`) ketika ada lawan yang sisa kartunya tinggal sedikit (rawan terkena **Pentung**).
   * Tampilkan modal rekapitulasi skor akhir ronde yang merinci **Poin Rangkaian (+)**, **Sisa Kartu (-)**, dan efek **PENTUNG! (+/-)** dengan animasi khusus jika terjadi pentung.