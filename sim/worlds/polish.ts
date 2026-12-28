// The one place for invented texts in another language. The search is tried with them, and each list says what it has to do.
/** What a text becomes in the index. */
export const BECOMES: [string, string[]][] = [
  ['b'.repeat(130) + ' depot', ['b'.repeat(128), 'depot']],
  ['Zażółć gęślą JAŹŃ, w 2. dépôt-cie!', ['zazolc', 'gesl', 'jazn', 'w', '2', 'depot', 'cie']],
  ['été Łódź łódź Straße Ærø þing', ['ete', 'lodz', 'lodz', 'strass', 'aer', 'thing']],
  ['Faktury dla klientów, fakturami klientkom', ['faktur', 'dla', 'klient', 'faktur', 'klientk']],
  ['Invoices for 3.12.2026 at 14:00', ['invoices', 'for', '3', '12', '2026', 'at', '14', '00']],
  ['Дом Дома', ['дом', 'дома']],
  ['東京タワー、大阪', ['東', '京', 'タ', 'ワ', 'ー', '大', '阪']],
  ['ราคาตู้', ['ร', 'า', 'ค', 'า', 'ต']],
  ['depot 👍🏽, 👩‍🚀 🇵🇱 ❤️ ❤', ['depot', '\ue000pic1f44d', '\ue000pic1f469', '\ue000pic1f680', '\ue000pic1f1f51f1f1', '\ue000pic2764', '\ue000pic2764']],
  ['© ® ™ 1️⃣', ['1']],
  [' … — ', []],
  ['a\u0000b c', ['a', 'b', 'c']],
];
/** The stems a word of a question stands for, its own first. */
export const STANDS_FOR: [string, string[]][] = [
  ['piątku', ['piatk', 'piatek', 'piatiek', 'piatc', 'pietk', 'pietc', 'piat']],
  ['zegarka', ['zegark', 'zegarek', 'zegariek', 'zegarzek', 'zegarc', 'zegarz']],
  ['flocie', ['floc', 'flot', 'flok']],
  ['dni', ['dni', 'dzien']],
  ['psa', ['psa', 'pies', 'psy', 'psu', 'psem', 'psow']],
  ['grudnia', ['grudn', 'grudzien', 'december', 'gruden', 'grudien']],
  ['december', ['december', 'grudzien', 'grudn', 'decembr', 'decemberz', 'decemberk', 'decemberc', 'decemberek']],
  ['miasto', ['miast', 'miaset', 'miasiet', 'miasc', 'miest', 'miesc']],
  ['książek', ['ksiazek', 'ksiazk', 'ksiazec', 'ksiazkin']],
  ['ząb', ['zab', 'zeb']],
  ['błędów', ['bled', 'blad', 'bld', 'bledz']],
  ['orły', ['orl', 'orel', 'oriel', 'orzel', 'orlies']],
  ['Krakowie', ['krakow', 'krak', 'krac']],
  ['invoices', ['invoices', 'invoics', 'invoicesk', 'invoicesc', 'invoicesek', 'invoic']],
  ['cities', ['cities', 'cits', 'citias', 'citiesk', 'citiesc', 'citiesek', 'cit']],
  ['planning', ['planning', 'plannineg', 'planninieg', 'plannindz', 'plann', 'plan']],
  ['sent', ['sent', 'send', 'senet', 'seniet', 'senc']],
  ['B2B', ['b2b']],
  ['to', ['to']],
  ['lekarz', ['lekarz', 'lekarez', 'lekariez', 'lekarzez', 'lekar', 'lekarzk', 'lekarzc', 'lekarzek', 'lekark', 'lekarc', 'lekarek']],
  ['prawniczką', ['prawniczk', 'prawniczek', 'prawnicziek', 'prawniczc', 'prawnik', 'prawnicz']],
  ['kierowcy', ['kierowc', 'kierowec', 'kierowiec', 'kierowt', 'kierowk', 'kierowczyn', 'kierowcies']],
  ['waitress', ['waitress', 'waiter', 'waiters', 'waitresses', 'waitrss', 'waitreses', 'waitresies']],
];
/** Two forms of a word that find each other. */
export const PAIRS: [string, string][] = [
  ['piątek', 'piątku'], ['zegarek', 'zegarka'], ['flota', 'flocie'], ['dzień', 'dni'], ['pies', 'psa'], ['grudzień', 'grudnia'],
  ['listopad', 'listopadzie'], ['maj', 'May'], ['kwiecień', 'April'], ['wniosek', 'wnioski'], ['książka', 'książek'], ['ręka', 'ręce'],
  ['noga', 'nodze'], ['Praga', 'Pradze'], ['mucha', 'musze'], ['miasto', 'mieście'], ['świat', 'świecie'], ['błąd', 'błędy'],
  ['ząb', 'zęby'], ['klient', 'klienci'], ['umowa', 'umów'], ['faktura', 'fakturze'], ['tydzień', 'tygodnie'], ['rok', 'lata'],
  ['człowiek', 'ludzie'], ['zamek', 'zamku'], ['węzeł', 'węzła'], ['domek', 'domka'], ['poseł', 'posła'], ['orzeł', 'orły'],
  ['droga', 'drodze'], ['biuro', 'biurze'], ['rada', 'radzie'], ['siostra', 'siostrze'], ['matka', 'matce'], ['Kraków', 'Krakowie'],
  ['gość', 'goście'], ['projekt', 'projekcie'], ['raport', 'raporcie'], ['spotkanie', 'spotkań'], ['okno', 'okien'], ['sen', 'snu'],
  ['cukier', 'cukru'], ['marzec', 'marca'], ['wrzesień', 'wrześniu'], ['kolega', 'koledze'], ['Łódź', 'Łodzi'], ['decyzja', 'decyzji'],
  ['invoice', 'invoices'], ['city', 'cities'], ['send', 'sent'], ['meet', 'met'], ['decide', 'decided'], ['plan', 'planning'],
  ['child', 'children'], ['rate', 'rates'], ['delivery', 'deliveries'], ['say', 'said'], ['budget', 'budgets'], ['box', 'boxes'],
  ['tax', 'taxes'], ['ryzyko', 'ryzyk'], ['święto', 'świąt'], ['przysięga', 'przysiąg'], ['wiedział', 'wiedzieli'], ['dach', 'dachu'],
  ['lekarz', 'lekarze'], ['ciocia', 'cioci'], ['babcia', 'babcię'], ['metr', 'metrze'], ['cennik', 'cenniki'], ['termin', 'terminy'],
  ['sierpień', 'August'], ['lekarz', 'lekarka'], ['lekarza', 'lekarkę'], ['dziennikarz', 'dziennikarką'], ['dyrektor', 'dyrektorka'], ['dyrektorze', 'dyrektorce'],
  ['nauczyciel', 'nauczycielki'], ['konsultant', 'konsultantka'], ['prawnik', 'prawniczka'], ['prawnikiem', 'prawniczce'], ['informatyk', 'informatyczka'], ['kierowca', 'kierowczyni'],
  ['dostawcy', 'dostawczynią'], ['sprzedawca', 'sprzedawczyni'], ['psycholog', 'psycholożka'], ['fotograf', 'fotografka'], ['tłumacz', 'tłumaczka'], ['prezes', 'prezeska'],
  ['architekt', 'architektka'], ['szef', 'szefowa'], ['krawiec', 'krawcowa'], ['mistrz', 'mistrzyni'], ['członek', 'członkini'], ['pielęgniarz', 'pielęgniarka'],
  ['recepcjonista', 'recepcjonistka'], ['programistą', 'programistkę'], ['księgowy', 'księgowa'], ['audytorem', 'audytorkę'], ['ekspert', 'ekspertka'], ['klient', 'klientka'],
  ['menedżer', 'menedżerki'], ['kucharz', 'kucharce'], ['sprzątacz', 'sprzątaczka'], ['kolega', 'koleżanka'], ['waiter', 'waitress'], ['actor', 'actresses'],
  ['położnik', 'położna'], ['aktor', 'aktorek'], ['malarz', 'malarek'], ['stolarz', 'stolarka'],
];
/** Two words that only look alike. */
export const APART: [string, string][] = [
  ['matter', 'mattress'], ['butter', 'buttress'], ['umowa', 'umysł'], ['zegarek', 'marzec'], ['invoice', 'voice'],
  ['depot', 'deposit'], ['plan', 'plac'], ['kosz', 'kot'], ['order', 'border'],
];
/** Words that would be cut to one that stands in nearly every English text. */
export const CUT_TOO_SHORT: [string, string][] = [
  ['nowy', 'now'], ['nowego', 'now'], ['nowych', 'now'], ['buty', 'but'], ['mosty', 'most'], ['willa', 'will'], ['pasta', 'past'], ['partia', 'part'], ['partii', 'part'], ['taka', 'tak'], ['jaki', 'jak'],
];
/** Rarer words, whose forms find each other only with their marks. */
export const WITH_MARKS: [string, string][] = [['dębami', 'dąb'], ['wzgląd', 'względem'], ['dąb', 'dęby']];
/** Each word finds every other one of its row, with its marks and without them. */
export const EVERY_ENDING = `
  faktura faktury fakturze fakturę fakturą faktur fakturom fakturami fakturach
  raport raportu raportowi raportem raporcie raporty raportów raportom raportami raportach
  spotkanie spotkania spotkaniu spotkaniem spotkań spotkaniom spotkaniami spotkaniach
  klient klienta klientowi klientem kliencie klienci klientów klientom klientami klientach
  mąż męża mężowi mężem mężowie mężów mężom mężami mężach
  ząb zęba zębem zęby zębów zębami zębach
  błąd błędu błędowi błędem błędy błędów błędom błędami błędach
  rząd rzędu rzędem rzędzie rzędy rzędów rzędami rzędach
  urząd urzędu urzędem urzędzie urzędy urzędów urzędom urzędami urzędach
  krąg kręgu kręgiem kręgi kręgów kręgami kręgach
  gałąź gałęzi gałęzie gałęzią gałęziami gałęziach
  pieniądz pieniądza pieniądze pieniędzy pieniądzom pieniędzmi pieniądzach
  książę księcia księciem
  wąż węża węże węży wężem wężami
  święto święta świąt świętem świętami świętach
  umowa umowy umowie umowę umową umów umowom umowami umowach
  zadanie zadania zadaniu zadaniem zadań zadaniom zadaniami zadaniach
  poprawka poprawki poprawce poprawkę poprawką poprawek poprawkom poprawkami poprawkach
  wersja wersji wersję wersją wersje wersjom wersjami wersjach
  sklep sklepu sklepowi sklepem sklepie sklepy sklepów sklepom sklepami sklepach
  magazyn magazynu magazynowi magazynem magazynie magazyny magazynów magazynach
  zwrot zwrotu zwrotowi zwrotem zwrocie zwroty zwrotów zwrotom zwrotami zwrotach
  plik pliku plikowi plikiem pliki plików plikom plikami plikach
  decyzja decyzji decyzję decyzją decyzje decyzjom decyzjami decyzjach
  zmiana zmiany zmianie zmianę zmianą zmian zmianom zmianami zmianach
  nowy nowa nowe nowego nowej nowemu nową nowym nowych nowymi nowi
  gotowy gotowa gotowe gotowego gotowej gotowych gotowym
  ważny ważna ważne ważnego ważnej ważnych ważnym
  duży duża duże dużego dużej dużych dużym
  zrobić zrobię zrobisz zrobi zrobimy zrobią zrobił zrobiła zrobili zrobiły zrobiłem zrobiłam zrobione zrobiony zróbmy zrób
  sprawdzić sprawdzę sprawdzi sprawdzimy sprawdził sprawdziła sprawdzili sprawdziłem sprawdzam sprawdza sprawdzone sprawdź sprawdźmy sprawdzenie
  działać działa działają działało działał działała działały działanie
  wysłać wyślę wyśle wysłał wysłała wysłali wysłałem wysłane wyślij wysyłam wysyła wysyłka
  pisać piszę pisze pisał pisała pisali pisałem pisz napisz napisał napisane
  czekać czekam czeka czekał czekała czekali czekałem czekamy
  potrzebować potrzebuję potrzebuje potrzebujemy potrzebował potrzebowała
  potrzebna potrzebne potrzebny potrzebnych potrzebnym
  testować testuję testuje testował testowała testowaliśmy testowane testuj testowanie
  robić robię robi robimy robią robił robiła robiłem robione
  widzieć widzę widzi widział widziała widzieli widziałem
  mówić mówię mówi mówił mówiła mówiłem mówiliśmy
  myśleć myślę myśli myślał myślała myślałem
  kupić kupię kupi kupił kupiła kupiłem kupione kupimy
  wróć wrócić wrócę wróci wrócił wróciła wrócimy
  zapisać zapisz zapisał zapisała zapisane zapisuje zapisuję
  ustawić ustawię ustawił ustaw ustawione ustawienie ustawienia
  pokazać pokaż pokazał pokazała pokazuje pokazane
  skończyć skończę skończył skończyła skończone skończyliśmy
  wydanie wydania wydaniu wydań
  problem problemu problemem problemie problemy problemów
  strona strony stronie stronę stroną stron stronach
  szybki szybka szybko szybkie szybciej
  poprawić poprawię poprawi poprawił poprawiła poprawiłem poprawione popraw poprawiam
  dodać dodam doda dodał dodała dodałem dodane dodaj dodajemy
  usunąć usunę usunie usunął usunęła usunąłem usunięte usuń usuwa usuwam
  zamówić zamówienie zamówienia zamówieniu zamówień zamówieniami zamówił zamówiła zamówię
  otworzyć otworzę otworzy otworzył otworzyła otwórz otwarte otwarty otwieram otwiera
  termin terminu terminowi terminem terminie terminy terminów terminach
  miesiąc miesiąca miesiącu miesiące miesięcy miesiącach
  godzina godziny godzinie godzinę godzin godzinach
  ręka ręki ręce rękę ręką rąk rękami rękach
  księga księgi księdze księgę księgą ksiąg księgami księgach
  regał regału regałowi regałem regale regały regałów regałach
  półka półki półce półkę półką półek półkami półkach
  skaner skanera skanerowi skanerem skanerze skanery skanerów skanerach
  pracownik pracownika pracownikowi pracownikiem pracowniku pracownicy pracowników pracownikom
  hasło hasła hasłu hasłem haśle haseł hasłach
  pudełko pudełka pudełku pudełkiem pudełek pudełkach
  cena ceny cenie cenę ceną cen cenom cenami cenach
  stół stołu stołowi stołem stole stoły stołów stołach
  dostawa dostawy dostawie dostawę dostawą dostaw dostawach
  data daty dacie datę datą dat datom datami datach
  mostu mostowi mostem moście mosty mostów mostach
  buta butem bucie buty butów butom butami butach
  pasta pasty paście pastę pastą pastami pastach
  partia partii partię partią partie partiom partiami partiach
  ostatni ostatnia ostatnie ostatniego ostatniej ostatniemu ostatnią ostatnim ostatnich ostatnimi
  tani tania tanie taniego taniej tanich tanim tańszy tańsza tańsze tańszego tańszych
  drogi droga drogie drogiego drogich droższy droższa droższe droższych
  prosty prosta proste prostego prostszy prostsze
  audyt audytu audytowi audytem audycie audyty audytów audytach
  las lasu lasowi lasem lesie lasy lasów lasach
  lato lata latem lecie
  obiad obiadu obiadem obiedzie obiady obiadów obiadach
  wyjazd wyjazdu wyjazdem wyjeździe wyjazdy wyjazdów wyjazdach
  kościół kościoła kościołowi kościołem kościele kościoły kościołów kościołach
  prosić proszę prosisz prosi prosimy proszą prosił prosiła prosili prosiłem
  zgłosić zgłoszę zgłosi zgłosił zgłosiła zgłosili zgłosiłem zgłoszone zgłoszenie zgłoszenia zgłoszeń
  pytać pytam pytasz pyta pytamy pytają pytał pytała pytali pytałem
  szukać szukam szuka szukamy szukał szukała szukali szukałem
  wybrać wybiorę wybierze wybierzemy wybierz wybrał wybrała wybrali wybrałem wybrane wybrany wybierać wybieram wybiera
  zebrać zbiorę zbierze zbierz zebrał zebrała zebrali zebrane zbierać zbieram zbiera
  przyjąć przyjmę przyjmie przyjmiemy przyjmij przyjął przyjęła przyjęli przyjąłem przyjęte przyjęty przyjmować przyjmuję przyjmuje
  zająć zajmę zajmie zajął zajęła zajęli zajęte zajęty zajmować zajmuje
`.trim().split('\n').map((row) => row.trim().split(' '));

/** What the person said, and what they ask for later. Each question finds its message and none of the others. */
export const SAID: { id: string; text: string; asked: string[] }[] = [
  { id: 'scanners', text: 'Skanery do magazynu przyjdą dopiero 15 stycznia, więc przed audytem niczego nie uruchomimy.', asked: ['skaner', 'skanerów magazyn', 'uruchomić', 'audyt styczeń', 'SKANERY'] },
  { id: 'returns', text: 'Zwroty przyjmujemy bez paragonu, jeśli klientka pokaże potwierdzenie w telefonie.', asked: ['zwrot', 'zwrotów bez paragonów', 'klient', 'potwierdzeń', 'telefon', 'pokazać', 'przyjął zwrot'] },
  { id: 'shelves', text: 'Półki w Eldmoor są za wąskie i trzeba je wymienić, zanim ułożymy na nich pudełka.', asked: ['półka', 'polka', 'półek', 'wymieniliśmy', 'pudełko', 'pudelek', 'Eldmoor'] },
  { id: 'invoice', text: 'Wysłałem księgowej fakturę za żółte skrzynki i czekam, aż ją zaksięguje.', asked: ['faktur', 'wysłać fakturę', 'wyślij', 'księgowa', 'ksiegowej', 'żółty', 'zolte', 'czekać', 'skrzynek'] },
  { id: 'error', text: 'Błędy w cenniku poprawiliśmy w piątek, ale sprawdź jeszcze raz ceny w euro 💶.', asked: ['błąd', 'blad', 'cenniki', 'poprawić', 'poprawione', 'piatek', 'sprawdzić cenę', '💶'] },
];

/** Questions as they are typed whole, with the message that each one finds, and the words nobody looks for. */
export const WHOLE_QUESTIONS: { asked: string; id: string; little: string[] }[] = [
  { asked: 'kiedy przyjdą skanery do magazynu?', id: 'scanners', little: ['kiedy', 'do'] },
  { asked: 'Czy przyjmujemy zwroty bez paragonu', id: 'returns', little: ['Czy', 'bez'] },
  { asked: 'co jest z półkami w Eldmoor', id: 'shelves', little: ['co', 'jest', 'z', 'w'] },
  { asked: 'gdzie jest faktura za skrzynki', id: 'invoice', little: ['gdzie', 'jest', 'za'] },
  { asked: 'dlaczego półki w Eldmoor', id: 'shelves', little: ['dlaczego', 'w'] },
  { asked: 'czemu nie poprawiliśmy cennika', id: 'error', little: ['czemu', 'nie'] },
];

/** Texts, and questions that hold none of their words, each with the text that answers it. The model has to find it, in either language. */
export const MEANT: { id: string; text: string; asked: string[] }[] = [
  { id: 'forklift', text: 'The forklift broke down again, and the mechanic comes on Thursday.', asked: ['When will the lifting truck be repaired?', 'kiedy ktoś naprawi wózek widłowy'] },
  { id: 'refund', text: 'Zwracamy klientom pieniądze najpóźniej po czternastu dniach.', asked: ['How long does a customer wait for a refund?', 'w jakim czasie oddajemy zapłatę'] },
  { id: 'rent', text: 'The landlord wants twelve percent more for the warehouse from March on.', asked: ['podwyżka czynszu za magazyn', 'Is our lease getting more expensive?'] },
  { id: 'hiring', text: 'Od lutego szukamy dwóch osób na nocną zmianę.', asked: ['Are we hiring anybody for the nights?', 'nowi pracownicy w nocy'] },
  { id: 'logo', text: 'She likes the green sign better, because the blue one looks like a bank.', asked: ['which colour did the client choose for the logo', 'jaki kolor szyldu wybrała klientka'] },
  { id: 'backup', text: 'Kopie zapasowe robią się o trzeciej w nocy na drugi dysk.', asked: ['Where do our backups go?', 'co się stanie, gdy padnie serwer'] },
  { id: 'holiday', text: 'I am away from the 6th to the 17th, and Lena decides meanwhile.', asked: ['kto zastępuje w czasie urlopu', 'Who is in charge during the vacation?'] },
  { id: 'damp', text: 'W piwnicy znów stoi woda, a kartony na dole są mokre.', asked: ['flooding in the basement', 'co zalało opakowania'] },
  { id: 'password', text: 'Nobody could sign in this morning, because the certificate had run out.', asked: ['dlaczego logowanie nie działało', 'reason for the outage of the login'] },
  { id: 'tax', text: 'Księgowa prosi o wszystkie rachunki do dziesiątego każdego miesiąca.', asked: ['deadline for handing in the receipts', 'do kiedy oddać faktury'] },
  { id: 'menu', text: 'The canteen will serve something without meat every day.', asked: ['czy będzie coś dla wegetarian', 'vegetarian lunch'] },
  { id: 'scanner', text: 'Czytniki kodów rozładowują się po czterech godzinach.', asked: ['battery life of the barcode scanners', 'jak długo działa skaner'] },
];
