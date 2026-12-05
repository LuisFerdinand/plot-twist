import type { ContentCategory, ContentLanguage, Intensity } from "@/lib/engine/settings";

/**
 * Bundled system library, in every supported content language. It seeds the
 * `content_library` / `secret_missions` tables (admins manage it from there)
 * and is the fallback when the database has no usable content.
 */
export type Localized<T = string> = Record<ContentLanguage, T>;

export interface ContentSeed {
  text: Localized;
  category: ContentCategory;
  intensity: Intensity;
}

const c = (intensity: Intensity, category: ContentCategory, en: string, id: string): ContentSeed => ({ text: { en, id }, category, intensity });

export const TRUTHS: ContentSeed[] = [
  c("casual", "icebreaker", "What's a tiny thing that instantly makes your day better?", "Hal kecil apa yang langsung bikin harimu lebih baik?"),
  c("casual", "food", "What's the most unhinged food combination you secretly love?", "Kombinasi makanan paling aneh apa yang diam-diam kamu suka?"),
  c("casual", "icebreaker", "Which fictional world would you move to tomorrow?", "Dunia fiksi mana yang mau kamu tinggali mulai besok?"),
  c("casual", "music", "What song would play every time you walk into a room?", "Lagu apa yang bakal diputar setiap kali kamu masuk ke ruangan?"),
  c("casual", "friends", "Who in this room would you call first in a zombie apocalypse?", "Siapa di ruangan ini yang pertama kamu telepon saat kiamat zombie?"),
  c("casual", "random", "What's a skill you'd learn instantly if you could?", "Keahlian apa yang ingin langsung kamu kuasai kalau bisa?"),
  c("casual", "icebreaker", "What's the best gift you've ever received?", "Apa hadiah terbaik yang pernah kamu terima?"),
  c("casual", "what-if", "If your pet could talk, what would it complain about?", "Kalau hewan peliharaanmu bisa bicara, apa yang bakal dia keluhkan?"),
  c("fun", "embarrassing", "What's the most embarrassing thing in your search history you're willing to share?", "Apa hal paling memalukan di riwayat pencarianmu yang berani kamu bagikan?"),
  c("fun", "social-media", "What's the last thing you screenshotted?", "Apa yang terakhir kali kamu screenshot?"),
  c("fun", "friends", "Which person here would survive longest on a reality show?", "Siapa di sini yang paling lama bertahan di acara reality show?"),
  c("fun", "random", "What's the most dramatic thing you've done over something tiny?", "Apa hal paling dramatis yang pernah kamu lakukan cuma gara-gara masalah sepele?"),
  c("fun", "embarrassing", "Have you ever waved back at someone who wasn't waving at you?", "Pernah nggak kamu balas melambai ke orang yang ternyata bukan melambai ke kamu?"),
  c("fun", "personal", "What's a lie you told as a kid that you never confessed?", "Kebohongan apa waktu kecil yang sampai sekarang belum kamu akui?"),
  c("fun", "social-media", "Which app do you open the most when you're avoiding responsibilities?", "Aplikasi apa yang paling sering kamu buka waktu lagi menghindari tanggung jawab?"),
  c("fun", "food", "What's your most chaotic late-night snack?", "Apa camilan tengah malam paling kacau yang pernah kamu makan?"),
  c("spicy", "romance", "Who was your first celebrity crush?", "Siapa seleb yang pertama kali kamu taksir?"),
  c("spicy", "romance", "What's the cheesiest pickup line you'd actually fall for?", "Gombalan paling receh apa yang sebenarnya bakal mempan ke kamu?"),
  c("spicy", "romance", "What's your idea of a perfect first date?", "Seperti apa kencan pertama yang sempurna menurutmu?"),
  c("spicy", "personal", "What's a green flag that instantly wins you over?", "Green flag apa yang langsung bikin kamu luluh?"),
  c("spicy", "romance", "Have you ever had a crush on a friend's sibling?", "Pernah naksir kakak atau adik temanmu sendiri?"),
  c("spicy", "social-media", "Have you ever liked an old post by accident while stalking someone?", "Pernah nggak sengaja nge-like postingan lama waktu lagi stalking seseorang?"),
  c("spicy", "personal", "What's the most impulsive thing you've done for someone you liked?", "Hal paling nekat apa yang pernah kamu lakukan demi orang yang kamu suka?"),
  c("spicy", "romance", "What's an ick that ended a crush instantly?", "Hal ilfil apa yang langsung bikin kamu berhenti naksir seseorang?"),
  c("chaos", "what-if", "If you had to swap lives with someone here for a week, who and why?", "Kalau harus tukar hidup dengan seseorang di sini selama seminggu, siapa dan kenapa?"),
  c("chaos", "random", "What's a conspiracy theory you half-believe?", "Teori konspirasi apa yang setengah kamu percayai?"),
  c("chaos", "what-if", "If you were a villain, what would your evil plan be?", "Kalau kamu jadi penjahat, apa rencana jahatmu?"),
  c("chaos", "friends", "Which person here would accidentally start a cult?", "Siapa di sini yang paling mungkin nggak sengaja bikin sekte?"),
  c("chaos", "random", "What's the weirdest thing you've ever done when nobody was watching?", "Apa hal teraneh yang pernah kamu lakukan waktu nggak ada yang lihat?"),
  c("chaos", "what-if", "If you could delete one invention from history, which one?", "Kalau bisa menghapus satu penemuan dari sejarah, kamu pilih yang mana?"),
  c("chaos", "roleplay", "Describe your morning routine as if it were a nature documentary.", "Ceritakan rutinitas pagimu seolah-olah itu film dokumenter alam liar."),
  c("chaos", "random", "What would your autobiography be titled?", "Apa judul autobiografimu?"),
  c("deep", "personal", "What's something you're proud of that nobody really knows about?", "Apa hal yang kamu banggakan tapi jarang ada yang tahu?"),
  c("deep", "personal", "When did you last change your mind about something important?", "Kapan terakhir kali kamu berubah pikiran soal hal yang penting?"),
  c("deep", "friends", "What's a memory with someone here that you think about a lot?", "Kenangan apa bersama seseorang di sini yang sering kamu ingat?"),
  c("deep", "personal", "What do you wish more people asked you about?", "Hal apa yang kamu harap lebih sering ditanyakan orang ke kamu?"),
  c("deep", "what-if", "What would you tell your younger self in one sentence?", "Apa yang ingin kamu katakan ke dirimu yang lebih muda dalam satu kalimat?"),
  c("deep", "personal", "What does a perfect ordinary day look like for you?", "Seperti apa hari biasa yang sempurna buatmu?"),
  c("deep", "friends", "What's something a friend did that changed your life a little?", "Apa hal yang pernah dilakukan temanmu yang sedikit mengubah hidupmu?"),
  c("deep", "personal", "What's a fear you've grown out of?", "Ketakutan apa yang sudah berhasil kamu lewati?"),
];

export const DARES: ContentSeed[] = [
  c("casual", "icebreaker", "Give everyone here a one-word compliment.", "Beri setiap orang di sini pujian satu kata."),
  c("casual", "music", "Hum a song and let the group guess it.", "Senandungkan sebuah lagu dan biarkan yang lain menebaknya."),
  c("casual", "roleplay", "Introduce yourself like a game-show host.", "Perkenalkan dirimu seperti pembawa acara kuis."),
  c("casual", "random", "Do your best impression of a famous cartoon laugh.", "Tirukan tawa tokoh kartun terkenal sebisamu."),
  c("casual", "food", "Describe your favourite snack like a fancy food critic.", "Deskripsikan camilan favoritmu seperti kritikus kuliner kelas atas."),
  c("casual", "friends", "Tell the group a two-sentence story starring the person to your left.", "Ceritakan kisah dua kalimat yang dibintangi orang di sebelah kirimu."),
  c("casual", "icebreaker", "Show everyone your best dance move for 10 seconds.", "Tunjukkan gerakan joget terbaikmu selama 10 detik."),
  c("casual", "random", "Speak only in questions until your next turn.", "Bicara hanya dengan kalimat tanya sampai giliranmu berikutnya."),
  c("fun", "social-media", "Show the group the 5th photo in your camera roll (skip if private).", "Tunjukkan foto ke-5 di galerimu (lewati kalau pribadi)."),
  c("fun", "roleplay", "Narrate what the person next to you is doing like a sports commentator.", "Komentari apa yang dilakukan orang di sebelahmu seperti komentator olahraga."),
  c("fun", "physical", "Do your best runway walk across the room.", "Lakukan catwalk terbaikmu melintasi ruangan."),
  c("fun", "music", "Rap a 4-line verse about the snacks in the room.", "Nge-rap 4 baris tentang camilan yang ada di ruangan."),
  c("fun", "embarrassing", "Recreate your most awkward photo pose.", "Tirukan pose foto paling canggung yang pernah kamu lakukan."),
  c("fun", "roleplay", "Talk like a pirate until your next turn.", "Bicara seperti bajak laut sampai giliranmu berikutnya."),
  c("fun", "social-media", "Let the group pick an emoji for you to send to a friend (no context).", "Biarkan yang lain memilih emoji untuk kamu kirim ke seorang teman (tanpa penjelasan)."),
  c("fun", "random", "Try to make someone laugh in 15 seconds without touching them.", "Coba bikin seseorang tertawa dalam 15 detik tanpa menyentuhnya."),
  c("spicy", "romance", "Describe your type using only three words.", "Jelaskan tipe idamanmu hanya dengan tiga kata."),
  c("spicy", "romance", "Give a dramatic movie-style confession of love to a houseplant or object.", "Nyatakan cinta secara dramatis ala film ke tanaman atau benda di sekitarmu."),
  c("spicy", "roleplay", "Deliver your best smooth pickup line to the group.", "Lontarkan gombalan termautmu ke semua orang."),
  c("spicy", "romance", "Act out a slow-motion romantic movie scene alone.", "Peragakan adegan film romantis dalam gerakan lambat sendirian."),
  c("spicy", "social-media", "Read out the last message you sent (skip if private).", "Bacakan pesan terakhir yang kamu kirim (lewati kalau pribadi)."),
  c("spicy", "romance", "Rate your own flirting skills and demonstrate.", "Nilai kemampuan menggodamu sendiri, lalu peragakan."),
  c("spicy", "roleplay", "Serenade the group with one line of a love song.", "Nyanyikan satu baris lagu cinta untuk semua orang."),
  c("spicy", "personal", "Reveal the most-used emoji on your keyboard and explain it.", "Tunjukkan emoji yang paling sering kamu pakai dan jelaskan alasannya."),
  c("chaos", "roleplay", "Pretend to be an AI assistant that has just become self-aware.", "Berpura-puralah jadi asisten AI yang baru saja sadar akan dirinya sendiri."),
  c("chaos", "physical", "Do 10 jumping jacks while saying the alphabet backwards.", "Lakukan 10 jumping jack sambil menyebutkan alfabet dari belakang."),
  c("chaos", "random", "Invent a new holiday and explain how we celebrate it.", "Ciptakan hari libur baru dan jelaskan cara merayakannya."),
  c("chaos", "roleplay", "Sell the group an ordinary object like it's a life-changing invention.", "Jual benda biasa ke semua orang seolah-olah itu penemuan yang mengubah hidup."),
  c("chaos", "music", "Sing your answer to the next question someone asks you.", "Jawab pertanyaan berikutnya yang ditujukan ke kamu sambil bernyanyi."),
  c("chaos", "random", "Create a secret handshake with the person to your right.", "Buat salam rahasia bersama orang di sebelah kananmu."),
  c("chaos", "roleplay", "Hold a 20-second press conference about your latest scandal (fictional).", "Adakan konferensi pers 20 detik tentang skandal terbarumu (fiktif)."),
  c("chaos", "physical", "Balance something on your head until your next turn.", "Taruh sesuatu di atas kepalamu dan jaga keseimbangannya sampai giliranmu berikutnya."),
  c("deep", "friends", "Tell someone here something you appreciate about them.", "Katakan ke seseorang di sini satu hal yang kamu hargai darinya."),
  c("deep", "personal", "Share a song that means something to you and why.", "Bagikan lagu yang berarti buatmu dan ceritakan alasannya."),
  c("deep", "friends", "Describe the group's friendship in one sentence.", "Gambarkan persahabatan kalian dalam satu kalimat."),
  c("deep", "personal", "Share a small goal you'll try this week. The group checks in later.", "Bagikan satu target kecil yang akan kamu coba minggu ini. Nanti yang lain akan menagihnya."),
  c("deep", "friends", "Thank someone here for something they probably forgot about.", "Ucapkan terima kasih ke seseorang di sini untuk hal yang mungkin sudah dia lupakan."),
  c("deep", "personal", "Name three things you're grateful for right now.", "Sebutkan tiga hal yang kamu syukuri saat ini."),
  c("deep", "friends", "Give the person on your left a genuine prediction for their future.", "Berikan ramalan tulus tentang masa depan orang di sebelah kirimu."),
  c("deep", "personal", "Share the best advice you've ever received.", "Bagikan nasihat terbaik yang pernah kamu terima."),
];

export const MOST_LIKELY: ContentSeed[] = [
  c("casual", "friends", "Who is most likely to accidentally become a millionaire?", "Siapa yang paling mungkin jadi miliarder secara nggak sengaja?"),
  c("casual", "friends", "Who is most likely to adopt ten pets?", "Siapa yang paling mungkin memelihara sepuluh hewan sekaligus?"),
  c("casual", "random", "Who is most likely to get lost in their own neighbourhood?", "Siapa yang paling mungkin tersesat di lingkungan rumahnya sendiri?"),
  c("casual", "food", "Who is most likely to eat dessert first?", "Siapa yang paling mungkin makan hidangan penutup duluan?"),
  c("casual", "friends", "Who is most likely to remember everyone's birthday?", "Siapa yang paling mungkin ingat ulang tahun semua orang?"),
  c("casual", "random", "Who is most likely to win a trivia night alone?", "Siapa yang paling mungkin memenangkan kuis trivia sendirian?"),
  c("casual", "music", "Who is most likely to become a famous musician?", "Siapa yang paling mungkin jadi musisi terkenal?"),
  c("casual", "friends", "Who is most likely to plan the perfect trip?", "Siapa yang paling mungkin merencanakan liburan yang sempurna?"),
  c("fun", "friends", "Who is most likely to laugh at their own joke before finishing it?", "Siapa yang paling mungkin tertawa sendiri sebelum leluconnya selesai?"),
  c("fun", "social-media", "Who is most likely to go viral by accident?", "Siapa yang paling mungkin viral secara nggak sengaja?"),
  c("fun", "random", "Who is most likely to fall asleep at a party?", "Siapa yang paling mungkin ketiduran di pesta?"),
  c("fun", "friends", "Who is most likely to send a text to the wrong group chat?", "Siapa yang paling mungkin salah kirim pesan ke grup chat?"),
  c("fun", "random", "Who is most likely to argue with a GPS?", "Siapa yang paling mungkin berdebat dengan GPS?"),
  c("fun", "food", "Who is most likely to rate every restaurant online?", "Siapa yang paling mungkin kasih ulasan online untuk setiap restoran?"),
  c("fun", "friends", "Who is most likely to show up late to their own party?", "Siapa yang paling mungkin telat datang ke pestanya sendiri?"),
  c("fun", "random", "Who is most likely to survive a horror movie?", "Siapa yang paling mungkin selamat di film horor?"),
  c("spicy", "romance", "Who is most likely to fall in love on vacation?", "Siapa yang paling mungkin jatuh cinta saat liburan?"),
  c("spicy", "romance", "Who is most likely to have a secret admirer?", "Siapa yang paling mungkin punya pengagum rahasia?"),
  c("spicy", "romance", "Who is most likely to plan an over-the-top proposal?", "Siapa yang paling mungkin merencanakan lamaran yang super heboh?"),
  c("spicy", "social-media", "Who is most likely to slide into a celebrity's DMs?", "Siapa yang paling mungkin nekat DM seleb?"),
  c("spicy", "romance", "Who is most likely to write a love song about their crush?", "Siapa yang paling mungkin menulis lagu cinta untuk gebetannya?"),
  c("spicy", "romance", "Who is most likely to get back with an ex?", "Siapa yang paling mungkin balikan sama mantan?"),
  c("chaos", "random", "Who is most likely to start a revolution over a minor inconvenience?", "Siapa yang paling mungkin memulai revolusi gara-gara masalah sepele?"),
  c("chaos", "what-if", "Who is most likely to be secretly a time traveller?", "Siapa yang paling mungkin diam-diam seorang penjelajah waktu?"),
  c("chaos", "random", "Who is most likely to befriend a raccoon?", "Siapa yang paling mungkin berteman dengan rakun?"),
  c("chaos", "what-if", "Who is most likely to survive alone on a desert island?", "Siapa yang paling mungkin bertahan hidup sendirian di pulau terpencil?"),
  c("chaos", "random", "Who is most likely to accidentally join a reality TV show?", "Siapa yang paling mungkin nggak sengaja ikut acara reality show?"),
  c("chaos", "what-if", "Who is most likely to become a supervillain?", "Siapa yang paling mungkin jadi penjahat super?"),
  c("deep", "friends", "Who is most likely to give the best advice at 3am?", "Siapa yang paling mungkin kasih nasihat terbaik jam 3 pagi?"),
  c("deep", "friends", "Who is most likely to change the world in a quiet way?", "Siapa yang paling mungkin mengubah dunia dengan cara yang tenang?"),
  c("deep", "friends", "Who is most likely to write a book about their life?", "Siapa yang paling mungkin menulis buku tentang hidupnya?"),
  c("deep", "friends", "Who is most likely to be there for you no matter what?", "Siapa yang paling mungkin selalu ada untukmu apa pun yang terjadi?"),
  c("deep", "friends", "Who is most likely to follow their dream no matter what?", "Siapa yang paling mungkin mengejar mimpinya apa pun rintangannya?"),
  c("deep", "friends", "Who is most likely to keep in touch for 30 years?", "Siapa yang paling mungkin tetap berteman sampai 30 tahun lagi?"),
];

export const SENTENCES: ContentSeed[] = [
  c("casual", "random", "The worst thing you could say during a job interview is ______.", "Hal terburuk yang bisa kamu ucapkan saat wawancara kerja adalah ______."),
  c("casual", "food", "The secret ingredient in grandma's famous soup is actually ______.", "Bahan rahasia di sup terkenal buatan nenek sebenarnya adalah ______."),
  c("casual", "random", "My superhero power would be ______, but only on Tuesdays.", "Kekuatan superku adalah ______, tapi cuma berlaku tiap hari Selasa."),
  c("casual", "music", "The title of my debut album is ______.", "Judul album perdanaku adalah ______."),
  c("casual", "random", "The real reason dinosaurs went extinct: ______.", "Alasan sebenarnya dinosaurus punah: ______."),
  c("casual", "icebreaker", "The best way to spend a rainy Sunday is ______.", "Cara terbaik menghabiskan hari Minggu yang hujan adalah ______."),
  c("casual", "random", "A terrible name for a pet goldfish is ______.", "Nama yang buruk untuk ikan mas peliharaan adalah ______."),
  c("casual", "what-if", "If cats could talk, the first thing they'd say is ______.", "Kalau kucing bisa bicara, hal pertama yang mereka katakan adalah ______."),
  c("fun", "social-media", "The most unhinged thing to post on a work account is ______.", "Hal paling nggak waras untuk diposting di akun kantor adalah ______."),
  c("fun", "random", "My autobiography is called ______.", "Autobiografiku berjudul ______."),
  c("fun", "friends", "The group chat was silent for three days after someone sent ______.", "Grup chat langsung sepi tiga hari setelah seseorang mengirim ______."),
  c("fun", "random", "The weirdest thing to bring to a picnic is ______.", "Barang paling aneh untuk dibawa piknik adalah ______."),
  c("fun", "food", "A new ice cream flavour nobody asked for: ______.", "Rasa es krim baru yang nggak diminta siapa pun: ______."),
  c("fun", "random", "The worst possible wedding theme is ______.", "Tema pernikahan paling buruk adalah ______."),
  c("fun", "what-if", "Aliens finally visited Earth and immediately complained about ______.", "Alien akhirnya datang ke Bumi dan langsung mengeluh soal ______."),
  c("fun", "random", "My villain origin story began when ______.", "Kisah awal aku jadi penjahat dimulai ketika ______."),
  c("spicy", "romance", "The worst thing to say on a first date is ______.", "Hal terburuk untuk diucapkan saat kencan pertama adalah ______."),
  c("spicy", "romance", "The most dramatic way to break up with someone is ______.", "Cara paling dramatis untuk putus dengan seseorang adalah ______."),
  c("spicy", "romance", "My dating profile bio would just say ______.", "Bio di profil kencanku cuma berisi ______."),
  c("spicy", "romance", "The unexpected thing that gives me butterflies is ______.", "Hal tak terduga yang bikin aku deg-degan adalah ______."),
  c("chaos", "what-if", "The government has been hiding ______ for decades.", "Pemerintah sudah menyembunyikan ______ selama puluhan tahun."),
  c("chaos", "random", "The next viral dance challenge involves ______.", "Tantangan joget viral berikutnya melibatkan ______."),
  c("chaos", "what-if", "In 3000 AD, historians will be confused by ______.", "Di tahun 3000, para sejarawan akan bingung dengan ______."),
  c("chaos", "random", "The worst theme park ride ever invented: ______.", "Wahana taman hiburan terburuk yang pernah diciptakan: ______."),
  c("chaos", "what-if", "My last words before being abducted by aliens: ______.", "Kata-kata terakhirku sebelum diculik alien: ______."),
  c("deep", "personal", "Something I wish I learned earlier: ______.", "Hal yang aku harap kupelajari lebih awal: ______."),
  c("deep", "friends", "A good friend is someone who ______.", "Teman yang baik adalah seseorang yang ______."),
  c("deep", "personal", "I feel most like myself when ______.", "Aku paling merasa jadi diri sendiri ketika ______."),
  c("deep", "personal", "The small thing that always makes me smile is ______.", "Hal kecil yang selalu bikin aku tersenyum adalah ______."),
  c("deep", "what-if", "If I could fix one problem in the world overnight, it would be ______.", "Kalau bisa menyelesaikan satu masalah dunia dalam semalam, aku pilih ______."),
];

export interface WordCategorySeed {
  id: string;
  name: Localized;
  words: Localized<string[]>;
}

const w = (id: string, en: string, idName: string, enWords: string[], idWords: string[]): WordCategorySeed => ({ id, name: { en, id: idName }, words: { en: enWords, id: idWords } });

export const IMPOSTOR_WORDS: WordCategorySeed[] = [
  w(
    "food",
    "Food",
    "Makanan",
    ["Pizza", "Sushi", "Taco", "Pancake", "Ramen", "Croissant", "Burrito", "Popcorn", "Dumpling", "Waffle"],
    ["Pizza", "Sushi", "Taco", "Panekuk", "Ramen", "Croissant", "Burrito", "Popcorn", "Pangsit", "Wafel"],
  ),
  w(
    "places",
    "Places",
    "Tempat",
    ["Airport", "Library", "Beach", "Casino", "Hospital", "Museum", "Gym", "Cinema", "Zoo", "Bowling alley"],
    ["Bandara", "Perpustakaan", "Pantai", "Kasino", "Rumah sakit", "Museum", "Gym", "Bioskop", "Kebun binatang", "Arena bowling"],
  ),
  w(
    "animals",
    "Animals",
    "Hewan",
    ["Penguin", "Giraffe", "Octopus", "Kangaroo", "Flamingo", "Sloth", "Owl", "Shark", "Panda", "Hedgehog"],
    ["Penguin", "Jerapah", "Gurita", "Kanguru", "Flamingo", "Kukang", "Burung hantu", "Hiu", "Panda", "Landak"],
  ),
  w(
    "jobs",
    "Jobs",
    "Pekerjaan",
    ["Astronaut", "Chef", "Detective", "Pilot", "Dentist", "Magician", "Firefighter", "DJ", "Librarian", "Barista"],
    ["Astronaut", "Koki", "Detektif", "Pilot", "Dokter gigi", "Pesulap", "Pemadam kebakaran", "DJ", "Pustakawan", "Barista"],
  ),
  w(
    "objects",
    "Everyday objects",
    "Benda sehari-hari",
    ["Umbrella", "Toothbrush", "Headphones", "Candle", "Backpack", "Mirror", "Scissors", "Pillow", "Keys", "Sunglasses"],
    ["Payung", "Sikat gigi", "Headphone", "Lilin", "Ransel", "Cermin", "Gunting", "Bantal", "Kunci", "Kacamata hitam"],
  ),
  w(
    "hobbies",
    "Hobbies",
    "Hobi",
    ["Karaoke", "Skateboarding", "Gardening", "Knitting", "Surfing", "Chess", "Camping", "Painting", "Baking", "Yoga"],
    ["Karaoke", "Skateboard", "Berkebun", "Merajut", "Selancar", "Catur", "Berkemah", "Melukis", "Membuat kue", "Yoga"],
  ),
  w(
    "movies",
    "Movie genres",
    "Genre film",
    ["Horror", "Romcom", "Western", "Musical", "Documentary", "Sci-fi", "Heist", "Superhero", "Mockumentary", "Anime"],
    ["Horor", "Komedi romantis", "Koboi", "Musikal", "Dokumenter", "Fiksi ilmiah", "Perampokan", "Superhero", "Mockumentary", "Anime"],
  ),
  w(
    "events",
    "Events",
    "Acara",
    ["Wedding", "Birthday", "Graduation", "Concert", "Sleepover", "Road trip", "Halloween", "Festival", "Job interview", "Picnic"],
    ["Pernikahan", "Ulang tahun", "Wisuda", "Konser", "Menginap bareng", "Road trip", "Halloween", "Festival", "Wawancara kerja", "Piknik"],
  ),
];

export interface MissionSeed {
  id: string;
  text: Localized;
  category: string;
}

const m = (id: string, category: string, en: string, idText: string): MissionSeed => ({ id, category, text: { en, id: idText } });

export const MISSION_CATEGORIES = ["words", "social", "group"] as const;

export const MISSIONS: MissionSeed[] = [
  m("m01", "words", "Get another player to say the word “banana”.", "Buat pemain lain mengucapkan kata “pisang”."),
  m("m02", "social", "Get someone to give you a high five.", "Buat seseorang tos denganmu."),
  m("m03", "social", "Convince another player to swap seats with you.", "Bujuk pemain lain untuk bertukar tempat duduk denganmu."),
  m("m04", "group", "Make the whole group laugh at the same time.", "Buat semua orang tertawa bersamaan."),
  m("m05", "words", "Get someone to mention a specific movie title.", "Buat seseorang menyebutkan judul film tertentu."),
  m("m06", "social", "Get a player to tell you their favourite colour.", "Buat seorang pemain memberi tahu warna favoritnya."),
  m("m07", "words", "Use the word “legendary” three times without anyone noticing.", "Ucapkan kata “legendaris” tiga kali tanpa ada yang sadar."),
  m("m08", "social", "Get someone to hum or sing a song.", "Buat seseorang bersenandung atau menyanyikan lagu."),
  m("m09", "words", "Make someone say “no way!”", "Buat seseorang berkata “masa sih!”"),
  m("m10", "social", "Get a player to compliment your outfit.", "Buat seorang pemain memuji pakaianmu."),
  m("m11", "group", "Start a slow clap and get at least one person to join.", "Mulai tepuk tangan pelan dan buat minimal satu orang ikut."),
  m("m12", "social", "Get someone to do a thumbs up.", "Buat seseorang mengacungkan jempol."),
  m("m13", "group", "Get two players to agree with a fake fact you invent (reveal later!).", "Buat dua pemain setuju dengan fakta palsu karanganmu (bongkar nanti!)."),
  m("m14", "words", "Get someone to say the name of a city.", "Buat seseorang menyebutkan nama sebuah kota."),
  m("m15", "social", "Get someone to offer you a snack or drink.", "Buat seseorang menawarimu camilan atau minuman."),
  m("m16", "words", "Make someone ask “what?” twice in a row.", "Buat seseorang bertanya “apa?” dua kali berturut-turut."),
  m("m17", "social", "Get a player to tell you about their weekend.", "Buat seorang pemain bercerita tentang akhir pekannya."),
  m("m18", "group", "Get the group to cheer for something.", "Buat semua orang bersorak untuk sesuatu."),
  m("m19", "words", "Get someone to mention an animal.", "Buat seseorang menyebutkan nama hewan."),
  m("m20", "social", "Get someone to stand up.", "Buat seseorang berdiri."),
  m("m21", "group", "Say “plot twist!” at the perfect moment and get a reaction.", "Ucapkan “plot twist!” di momen yang pas dan dapatkan reaksi."),
  m("m22", "social", "Get someone to recommend you a song.", "Buat seseorang merekomendasikan lagu untukmu."),
  m("m23", "words", "Get someone to use the word “literally”.", "Buat seseorang mengucapkan kata “beneran”."),
  m("m24", "social", "Get a player to guess your star sign.", "Buat seorang pemain menebak zodiakmu."),
];
