import type { Language } from './language.ts';

// The words and the endings of each language that the search knows, without their marks. language.ts says what each list is for.
const PAST = 'c l la lo li ly lem lam les las lismy lysmy liscie lyscie lby laby loby liby lyby lbym labym';
const MADE = 'ny na ne no nego nej nemu nych nym nymi nie nia niu niem niom niami niach';

export const LANGUAGES: Record<'polish' | 'english', Language> = {
  polish: {
    little: `
      a aby albo ale am ani az bardzo bez bo by byc byl byla byli bylo byly beda bedzie ci co czemu czy czyli dla dlaczego do gdy gdzie go i ich ile im
      iz ja jak jaka jaki jakie jako jakies je jeden jego jej jest jestem jeszcze jesli ju juz kiedy kto ktora ktore ktory ktorych ktorym
      ktos ku lub ma mam maja mi mial miala mialo mnie moj moja moje my na nad nam nas nasz nasza nasze nia nich nie niej nim no o od on
      ona one oni ono oraz pod po poza przed przez przy sa se siebie sie sobie swoj swoja swoje ta tak taka taki takie tam te tego tej tem
      ten teraz tez to tu tutaj twoj twoja twoje ty tych tylko tym u w wam was we wiec wszystko z za zas zawsze ze zeby
    `,
    everywhere: 'jak tak',
    whole: '',
    endings: 'ami ach ego emu ych ymi ich owi ow om em ie ej ia ii a e i y u o',
    further: 'iejszy iejsza iejsze iejszego iejszej iejszemu iejszych iejszym iejszymi szy sza sze szego szej szemu szych szym szymi ym ymi im imi',
    exchanged: '',
    verbs: [
      { least: 3, themes: 'owa', ends: PAST, instead: 'ow uj' },
      { least: 2, themes: 'ia ie a e i y', ends: PAST },
      { least: 3, themes: 'u', ends: 'j je jesz jemy jecie ja', instead: 'ow uj' },
      { least: 3, themes: 'ia a', ends: 'm sz my cie ja j jcie jmy' },
      { least: 3, themes: 'i y', ends: 'sz my cie' },
      { least: 4, themes: 'owa', ends: MADE, instead: 'ow uj' },
      { least: 4, themes: 'ia ie io a e o', ends: MADE },
    ],
    own: 'ac',
    hissed: `
      sz si
      szcz sci
    `,
    changes: `
      t c
      k c
      g dz
      r rz
      d dz
      ch sz
      st sc
      zd zdz
    `,
    men: 'arz erz ist yst or er el nt kt rt ot og af cz es at ad ol et in',
    prefixes: 'do na nad o po pod prze przy roz u w wy z za',
    prefixed: `
      pisac pisze piszesz piszemy piszecie pisza pisz pisal pisala pisali pisalem pisalam pisane pisany pisana pisywac pisuje pisuja
      slac sle slesz slemy sla slij slal slala slali slalem slalam slane slany slana sylac sylam syla sylamy sylaja sylal sylala sylali sylka
      brac biore bierzesz bierze bierzemy bierzecie biora bierz bral brala brali bralem bralam brane brany brana bierac bieram biera bieramy bieraja bieral bierala bior
      jac jme jmiesz jmie jmiemy jma jmij jal jela jeli jalem jelam jete jety jeta jecie jmowac jmuje jmuja jmujemy jmowal jmowala jmowali
    `,
    forms: `
      dzien dnia dni dniem dniu dniach
      tydzien tygodnia tygodnie tygodni tygodniu
      rok roku lata lat latach
      lato lata latem lecie
      data daty dacie date dat datom datami datach
      buta butowi butem bucie buty butow butom butami butach
      mostu mostowi mostem moscie mosty mostow mostom mostami mostach
      pasta pasty pascie paste pastom pastami pastach
      sen snu sny snow
      pies psa psy psu psem psow
      czlowiek czlowieka ludzie ludzi ludziom ludzmi
      dziecko dziecka dzieci dzieciom
      brat brata bracia braci
      ksiadz ksiedza ksieza
      przyjaciel przyjaciela przyjaciele przyjaciol
      reka reki rece reke rekami rekach rak
      oko oka oczy oczu
      ucho ucha uszy uszu
      imie imienia imiona imion
      sto stu setka
      dwa dwie dwoch
      trzy trzech
      cztery czterech
      kolega kolezanka kolezanki
      poloznik poloznika polozna poloznej
      maz meza mezowi mezem mezowie mezow mezom mezami mezach
      zab zeba zebem zeby zebow zebami zebach
      blad bledu bledowi bledem bledy bledow bledom bledami bledach
      rzad rzedu rzedem rzedzie rzedy rzedow rzedami rzedach
      urzad urzedu urzedem urzedzie urzedy urzedow urzedom urzedami urzedach
      krag kregu kregiem kregi kregow kregami kregach
      okrag okregu okregi okregow
      galaz galezi galezie galezia galeziami galeziach
      pieniadz pieniadza pieniadze pieniedzy pieniadzom pieniedzmi pieniadzach
      ksiaze ksiecia ksieciem
      waz weza weze wezy wezem wezami
      swieto swieta swiat swietem swietami swietach
      isc idzie szedl szla poszedl poszla poszli
      jechac jedzie pojechal
      wziac wezmie wzial wziela
      dac daje dal dala
      pisac pisze piszesz piszemy pisza pisz pisal pisala pisali pisalem pisalam napisac napisze napisz napisal napisala napisali napisalem napisalam napisane napisany napisana
      moc moge mozesz moze mozemy moga mogl mogla mogli moglem moglam
      chciec chce chcesz chcemy chca chcial chciala chcieli chcialem chcialam
      wiedziec wiem wiesz wie wiemy wiedza wiedzial wiedziala wiedzieli wiedzialem wiedzialam
      miec mam masz mamy maja mial miala mieli mialem mialam
      usunac usune usunie usun usunal usunela usuneli usunalem usunelam usuniete usuniety usunieta usuwac usuwa usuwam usuwaja
      otworzyc otworze otworzy otworz otworzyl otworzyla otwarte otwarty otwarta otwierac otwieram otwiera otwieraja
      zamknac zamkne zamknie zamknij zamknal zamknela zamkneli zamkniete zamkniety zamknieta zamykac zamykam zamyka
      zaczac zaczne zacznie zacznij zaczal zaczela zaczeli zaczete zaczety zaczynac zaczynam zaczyna
      znalezc znajde znajdzie znajdz znalazl znalazla znalezli znalazlem znalazlam znalezione znaleziony znajduje
      dostac dostane dostanie dostal dostala dostali dostalem dostalam dostaje
      powiedziec powiem powie powiedz powiedzial powiedziala powiedzieli powiedzialem powiedzialam
      robic robie robi robisz robimy robia robil robila robili robilem robilam robione
      dodac dodam doda dodamy dodadza dodaj dodal dodala dodali dodalem dodalam dodane dodany dodana dodaje dodajemy dodaja dodawac
      mowic mowie mowi mowimy mowia mowil mowila mowili mowilem mowilam mowilismy
      myslec mysle mysli myslimy mysla myslal myslala mysleli myslalem myslalam
      kupic kupie kupi kupimy kupia kup kupil kupila kupili kupilem kupilam kupione kupiony kupiona
      pokazac pokaze pokazemy pokaz pokazal pokazala pokazali pokazalem pokazalam pokazane pokazuje pokazuja
      zapisac zapisze zapisz zapisal zapisala zapisali zapisalem zapisalam zapisane zapisany zapisana zapisuje zapisuja
      przyjsc przyjde przyjdzie przyszedl przyszla przyszlo przyszli przychodzi przychodza
      placic place zaplacic zaplacil zaplata
      las lasu lasowi lasem lesie lasy lasow lasom lasami lasach
      pytac pytam pytasz pyta pytamy pytaja pytaj pytal pytala pytali pytalem pytalam
      zebrac zebral zebrala zebrali zebralem zebralam zebrane zebrany zebrana zbiore zbierze zbierzemy zbiora zbierz zbierac zbieram zbiera zbieramy zbieraja zbieral
      odebrac odebral odebrala odebrali odebralem odebralam odebrane odebrany odebrana odbiore odbierze odbierzemy odbiora odbierz odbierac odbieram odbiera odbieramy odbieraja odbieral odbior
    `,
    stems: `
      tan tansz
      drog drozsz
      dlug dluzsz
      krotk krotsz
      wysok wyzsz
      nisk nizsz
      blisk blizsz
      szerok szersz
      lekk lzejsz
      ciezk ciezsz
      duz wieksz
      mal mniejsz
      dobr lepsz
    `,
    months: `
      styczen stycznia styczniu
      luty lutego lutym
      marzec marca marcu
      kwiecien kwietnia kwietniu
      maj maja maju
      czerwiec czerwca czerwcu
      lipiec lipca lipcu
      sierpien sierpnia sierpniu
      wrzesien wrzesnia wrzesniu
      pazdziernik pazdziernika pazdzierniku
      listopad listopada listopadzie
      grudzien grudnia grudniu
    `,
  },
  english: {
    little: `
      a about after all also am an and any are as at be been before being but by can could did do does for from had has have he her him his
      how i if in into is it its just many me much my no nor not of on or our out over s she should so some t than that the their them then there
      these they this those to too under until up us very was we were what when where which while who whom whose why will with would you your don doesn didn isn aren wasn weren won couldn ll re ve
    `,
    everywhere: 'all and any are but can did don ever for had has her him his how man may men most new non not now off old one our out own part past per read run saw say see she the them then too two use was who why will you',
    whole: 'date',
    endings: '',
    further: '',
    exchanged: 's es ed ing',
    verbs: [],
    own: '',
    hissed: '',
    changes: '',
    men: '',
    prefixes: '',
    prefixed: '',
    forms: `
      waiter waiters waitress waitresses
      actor actors actress actresses
      host hosts hostess hostesses
      steward stewards stewardess stewardesses
      child children
      person people
      man men
      woman women
      day daily
      send sent
      say says saying said
      pay pays paying paid
      buy buys buying bought
      sell sold
      make makes making made
      take takes taking took taken
      give gives giving gave given
      get gets getting got gotten
      go goes going went gone
      come comes coming came
      meet met
      hold held
      tell told
      write writes writing wrote written
      choose chooses choosing chose chosen
      leave leaves leaving left
      keep kept
      build built
      break broke broken
      speak spoke spoken
      think thought
      bring brought
      find found
      lose loses losing lost
      spend spent
      teach taught
      know knew known
      begin began begun
      drive drives driving drove driven
      run runs running ran
      see sees seeing saw seen
      use uses using used
      lie lies lying lied
      die dies dying died
      tie ties tying tied
      owe owes owing owed
      age ages aging aged
      shelf shelves
      knife knives
      half halves
      life lives
      leaf leaves
      wife wives
      self selves
      loaf loaves
      thief thieves
    `,
    stems: '',
    months: `
      january
      february
      march
      april
      may
      june
      july
      august
      september
      october
      november
      december
    `,
  },
};
