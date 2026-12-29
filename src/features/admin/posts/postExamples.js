// Три готовых примера постов — по одному на шаблон (кнопки «Создать из примера» в конструкторе; те же посты лежат файлами JSON
// в _stand/posts/ — их можно загрузить через «Загрузить из JSON»). Фразы — живая разговорная лексика уровня A2–B1.
// Фото — заглушки (public/posts/stub-pit*.svg): перед публикацией замени на свои картинки с Питом.
//  • «пары» — фразы из нескольких слов: под постом получится мини-игра «Выбери перевод»;
//  • «фото с подписью» — шесть отдельных слов с разными переводами: после озвучки получится настоящая «Встряхни память»;
//  • «формула» — играют только три «склеенных» слова: мини-игра.
const SQ = '/posts/stub-pit.svg', WIDE = '/posts/stub-pit-wide.svg'
const pair = (en, ru, play = true) => ({ en, ru, img: SQ, play })
const block = (en, ru, note, ex, exRu) => ({ en, ru, note, ex, exRu, img: WIDE, play: true })
const part = (en, ru, play = false) => ({ en, ru, img: '', play })

export const POST_EXAMPLES = [
  {
    key: 'pairs', format: 'pithy-post', v: 1, title: 'Когда нужна пауза', showTranslation: 'always', gameEnabled: true,
    slides: [
      { type: 'pairs', rows: [pair('Give me a minute', 'Дай мне минутку'), pair('I need a break', 'Мне нужен перерыв')] },
      { type: 'pairs', rows: [pair('Not now', 'Не сейчас'), pair('Maybe later', 'Может, позже')] },
      { type: 'pairs', rows: [pair('Count me out', 'Я пас'), pair("I'm in!", 'Я в деле!')] },
    ],
  },
  {
    key: 'photo', format: 'pithy-post', v: 1, title: 'Bored или boring?', showTranslation: 'always', gameEnabled: true,
    slides: [
      { type: 'photo', blocks: [
        block('bored', 'скучающий', 'так говорят о себе: мне скучно', "I'm so bored today.", 'Мне сегодня так скучно.'),
        block('boring', 'скучный', 'так говорят о том, что наводит скуку', 'This movie is boring.', 'Этот фильм скучный.'),
      ] },
      { type: 'photo', blocks: [
        block('tired', 'уставший', 'сил больше нет', 'We are tired after the trip.', 'Мы устали после поездки.'),
        block('tiring', 'утомительный', 'то, что отнимает силы', 'The trip was tiring.', 'Поездка была утомительной.'),
      ] },
      { type: 'photo', blocks: [
        block('excited', 'взволнованный', 'ждёшь чего-то с радостью', "I'm excited about the weekend!", 'Жду выходных с нетерпением!'),
        block('exciting', 'захватывающий', 'то, от чего дух захватывает', 'The game was exciting.', 'Игра была захватывающей.'),
      ] },
    ],
  },
  {
    key: 'formula', format: 'pithy-post', v: 1, title: 'Слова-склейки', showTranslation: 'tap', gameEnabled: true,
    slides: [
      { type: 'formula', parts: [part('breakfast', 'завтрак'), part('lunch', 'обед'), part('brunch', 'бранч', true)], note: 'Поздний завтрак, который плавно перешёл в обед.' },
      { type: 'formula', parts: [part('smoke', 'дым'), part('fog', 'туман'), part('smog', 'смог', true)], note: 'Так называют грязный воздух над большим городом.' },
      { type: 'formula', parts: [part('web', 'сеть'), part('seminar', 'семинар'), part('webinar', 'вебинар', true)], note: 'Занятие, которое идёт онлайн: все сидят дома, а учатся вместе.' },
    ],
  },
]
