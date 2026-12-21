/**
 * Zestawy do panelu Emotikony w Chart Lab (karty jak w TradingView: Emotikony, Naklejki, Ikony).
 * Emotikony to zwykłe znaki Unicode, naklejki i ikony są nasze własne (napisy i symbole), bez grafik TradingView.
 */
export interface EmojiCat {
  id: string;
  icon: string;
  name: string;
  items: string[];
}

const split = (s: string): string[] => [...new Intl.Segmenter('pl', { granularity: 'grapheme' }).segment(s.replace(/\s+/g, ''))].map((x) => x.segment);

export const EMOJI_CATS: EmojiCat[] = [
  { id: 'smile', icon: '😀', name: 'Buźki osoby', items: split('😀😃😄😁😆😅😂🤣😊😇🙂🙃😉😌😍🥰😘😗😙😚😋😛😝😜🤪🤨🧐🤓😎🤩🥳😏😒😞😔😟😕🙁😣😖😫😩🥺😢😭😤😠😡🤬🤯😳🥵🥶😱😨😰😥😓🤗🤔🤭🤫🤥😶😐😑😬🙄😯😦😧😮😲🥱😴🤤😪😵🤐🥴🤢🤮🤧😷🤒🤕🤑🤠😈👿👹👺🤡💩👻💀👽🤖🎃😺😸😹😻😼😽🙀😿😾👋🤚✋🖖👌🤌🤏✌️🤞🤟🤘🤙👈👉👆👇☝️👍👎✊👊🤛🤜👏🙌👐🤲🙏💪') },
  { id: 'nature', icon: '🐂', name: 'Zwierzęta i natura', items: split('🐂🐻🐮🐷🐸🐵🙈🙉🙊🐔🐧🐦🐤🦆🦅🦉🦇🐺🐗🐴🦄🐝🐛🦋🐌🐞🐜🦂🐢🐍🦖🦕🐙🦑🦐🦀🐡🐠🐟🐬🐳🐋🦈🐊🐅🐆🦓🦍🐘🦛🦏🐪🦒🦘🐃🐄🐎🐖🐏🐑🐐🦌🐕🐈🐓🦃🦚🦜🐇🐁🐀🐿️🦔🌵🎄🌲🌳🌴🌱🌿☘️🍀🍃🍂🍁🍄🌾💐🌷🌹🥀🌺🌸🌼🌻🌞🌝🌛🌚🌕🌑🌙⭐🌟💫✨⚡🔥🌈☀️⛅☁️🌧️⛈️❄️☃️💧🌊') },
  { id: 'food', icon: '🍕', name: 'Jedzenie', items: split('🍏🍎🍐🍊🍋🍌🍉🍇🍓🍈🍒🍑🥭🍍🥥🥝🍅🥑🥦🥒🌶️🌽🥕🥔🥐🍞🥖🧀🥚🍳🥞🥓🥩🍗🍖🌭🍔🍟🍕🥪🌮🌯🥗🍝🍜🍲🍣🍱🍤🍙🍚🍘🍥🍦🍧🍨🍩🍪🎂🍰🧁🍫🍬🍭🍮🍯🍼☕🍵🍺🍻🥂🍷🥃🍸🍹🍾🧊') },
  { id: 'sport', icon: '⚽', name: 'Aktywności', items: split('⚽🏀🏈⚾🎾🏐🏉🎱🏓🏸🏒🏑🏏⛳🏹🎣🥊🥋⛸️🎿🏂🏋️🤸⛹️🤺🏇🧘🏄🏊🚴🏆🥇🥈🥉🏅🎖️🎗️🎫🎟️🎪🎭🎨🎬🎤🎧🎼🎹🥁🎷🎺🎸🎻🎲♟️🎯🎳🎮🎰🧩') },
  { id: 'travel', icon: '🚀', name: 'Podróże i miejsca', items: split('🚀🛸🛰️✈️🛫🛬🚁⛵🚤🛳️🚢🚗🚕🚙🚌🏎️🚓🚑🚒🚐🛻🚚🚜🏍️🛵🚲🛴🚨🚥🚦🗺️🗽🗼🏰🏯🏟️🎡🎢🎠⛲🏖️🏝️🏜️🌋⛰️🏔️🗻🏕️🏠🏡🏢🏭🏦🏛️⛪🕌🌃🌆🌇🌉🌌🎆🎇') },
  { id: 'objects', icon: '💡', name: 'Przedmioty', items: split('💡🔦🕯️💰💵💴💶💷🪙💳💎⚖️🧰🔧🔨⚒️🛠️⛏️🔩⚙️🧱⛓️🧲🔫💣🧨🔪🗡️⚔️🛡️🔮📿💈⚗️🔭🔬🩺💊💉🧬🦠🧪🌡️🧹🧺🧻🚽🛁🔑🗝️🚪🛋️🛏️🖼️🛍️🛒🎁🎈🎏🎀🎊🎉📱💻⌨️🖥️🖨️🖱️💽💾💿📀📷📹🎥📞☎️📟📠📺📻⏱️⏲️⏰🕰️⌛⏳📡🔋🔌📈📉📊📋📌📍📎🖇️📏📐✂️🗃️🗄️🗑️🔒🔓🔏🔐📝✏️🖊️🖋️✒️🖌️🖍️📒📕📗📘📙📚📖🔖🔗📰🗞️📣📢🔔🔕') },
  { id: 'symbols', icon: '❤️', name: 'Symbole', items: split('❤️🧡💛💚💙💜🖤🤍🤎💔❣️💕💞💓💗💖💘💝💟☮️✝️☯️☢️☣️📴🆚🉐㊙️㊗️🅰️🅱️🆎🆑🅾️🆘❌⭕🛑⛔📛🚫💯💢♨️🚷🚯🚳🚱🔞📵🚭❗❕❓❔‼️⁉️🔅🔆〽️⚠️🚸🔱⚜️🔰♻️✅🈯💹❇️✳️❎🌐💠Ⓜ️🌀💤🏧🚾♿🅿️🛗🔣ℹ️🔤🔡🔠🆖🆗🆙🆒🆕🆓0️⃣1️⃣2️⃣3️⃣4️⃣5️⃣6️⃣7️⃣8️⃣9️⃣🔟🔢#️⃣*️⃣⏏️▶️⏸️⏯️⏹️⏺️⏭️⏮️⏩⏪⏫⏬◀️🔼🔽➡️⬅️⬆️⬇️↗️↘️↙️↖️↕️↔️↪️↩️⤴️⤵️🔀🔁🔂🔄🔃➕➖➗✖️♾️💲💱™️©️®️〰️➰➿🔚🔙🔛🔝🔜✔️☑️🔘🔴🟠🟡🟢🔵🟣⚫⚪🟤🔺🔻🔸🔹🔶🔷🔳🔲▪️▫️◾◽◼️◻️🟥🟧🟨🟩🟦🟪⬛⬜🟫🔈🔇🔉🔊') },
  { id: 'flags', icon: '🏁', name: 'Flagi', items: split('🏁🚩🎌🏴🏳️🏳️‍🌈🇵🇱🇺🇸🇪🇺🇬🇧🇩🇪🇫🇷🇮🇹🇪🇸🇺🇦🇨🇦🇯🇵🇨🇳🇰🇷🇮🇳🇧🇷🇲🇽🇦🇷🇦🇺🇳🇿🇨🇭🇸🇪🇳🇴🇩🇰🇫🇮🇳🇱🇧🇪🇦🇹🇨🇿🇸🇰🇭🇺🇷🇴🇧🇬🇬🇷🇹🇷🇮🇱🇦🇪🇸🇦🇸🇬🇭🇰🇹🇼🇿🇦🇸🇻🇳🇬') },
];

/** Naklejki: krótkie napisy rynkowe na kolorowym tle (własne, nie grafiki TradingView). */
export const STICKERS: Array<{ text: string; color: string }> = [
  { text: 'HODL', color: '#f7931a' },
  { text: 'KUP', color: '#089981' },
  { text: 'SPRZEDAJ', color: '#f23645' },
  { text: 'TO THE MOON 🚀', color: '#2962ff' },
  { text: 'BYK 🐂', color: '#089981' },
  { text: 'NIEDŹWIEDŹ 🐻', color: '#f23645' },
  { text: 'ATH', color: '#9c27b0' },
  { text: 'DNO?', color: '#00bcd4' },
  { text: 'SZCZYT?', color: '#ff9800' },
  { text: 'FOMO', color: '#e91e63' },
  { text: 'REKT', color: '#b71c1c' },
  { text: 'DCA', color: '#4caf50' },
  { text: 'HALVING', color: '#f7931a' },
  { text: 'WYBICIE', color: '#26a69a' },
  { text: 'FAKEOUT', color: '#795548' },
  { text: 'CZEKAM ⏳', color: '#607d8b' },
  { text: 'TU WCHODZĘ', color: '#1e88e5' },
  { text: 'STOP', color: '#d32f2f' },
  { text: 'CEL 🎯', color: '#43a047' },
  { text: 'UWAGA ⚠️', color: '#fb8c00' },
];

/** Ikony: proste symbole w kolorze rysunku. */
export const ICON_SET: string[] = split('★☆✓✗✔✘⚠⚡♥♦♣♠●○■□▲△▼▽◆◇►◄↑↓←→↗↘↙↖⇧⇩⇦⇨⬆⬇⬅➡₿$€£¥%#@∞≈≠±×÷√∑∆Ωπ①②③④⑤⑥⑦⑧⑨⑩✦✧✪✫✬✭✮✯✰☀☁☂☃☄☎☏⌚⌛⏰⏳⚑⚐⚙⚖⚔⚓⚒✂✈✉✎✏✒❄❤❗❓');
