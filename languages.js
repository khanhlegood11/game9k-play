/* Interface translations. Game titles, descriptions and embedded games come from their providers. */
(() => {
  const translations = {
    vi: ['Cổng thông tin Game9K','Kho trò chơi Game9K: chơi miễn phí trên trình duyệt, không cần cài đặt.','🔍 Tìm trò chơi...','Bài viết','Chọn thể loại','🎮 Chơi gần đây trên trang này:','CHƠI NGAY','Xem thêm ›','Đóng','Cuộn sang trái','Cuộn sang phải','Trang trước','Trang tiếp theo', ['Game9K','Giải đố','Bắn bóng','Arcade','Match-3','Mahjong','Đố vui','Bạn gái','Thể thao','Đua xe','Bài và trí nhớ','Bắn bóng siêu cấp','Phiêu lưu','Platform','2048','Stickman','Bắn súng']],
    en: ['Game9K Portal','The Game9K catalog: free browser games, no installation needed.','🔍 Search games...','Articles','Select a category','🎮 Recently played on this page:','PLAY NOW','Show more ›','Close','Scroll left','Scroll right','Previous page','Next page',['Game9K','Puzzle','Bubble shooter','Arcade','Match-3','Mahjong','Quiz','Girls','Sports','Racing','Cards and memory','Super bubble shooter','Adventure','Platform','2048','Stickman','Shooting']],
    zh: ['Game9K 门户','Game9K 游戏目录：免费浏览器游戏，无需安装。','🔍 搜索游戏...','文章','选择类别','🎮 最近玩过的游戏：','立即玩','查看更多 ›','关闭','向左滚动','向右滚动','上一页','下一页',['Game9K','益智','泡泡射击','街机','消除','麻将','问答','女孩','体育','赛车','纸牌与记忆','超级泡泡射击','冒险','平台','2048','火柴人','射击']],
    es: ['Portal Game9K','El catálogo de Game9K: juegos gratis en el navegador, sin instalación.','🔍 Buscar juegos...','Artículos','Selecciona una categoría','🎮 Jugados recientemente en esta página:','JUGAR AHORA','Ver más ›','Cerrar','Desplazar a la izquierda','Desplazar a la derecha','Página anterior','Página siguiente',['Game9K','Puzles','Burbujas','Arcade','Match-3','Mahjong','Preguntas','Chicas','Deportes','Carreras','Cartas y memoria','Super burbujas','Aventura','Plataformas','2048','Stickman','Disparos']],
    hi: ['Game9K पोर्टल','Game9K पर मुफ़्त ब्राउज़र गेम खेलें, बिना इंस्टॉल किए।','🔍 गेम खोजें...','लेख','श्रेणी चुनें','🎮 हाल में खेले गए गेम:','अभी खेलें','और देखें ›','बंद करें','बाएँ स्क्रॉल करें','दाएँ स्क्रॉल करें','पिछला पृष्ठ','अगला पृष्ठ',['Game9K','पहेली','बबल शूटर','आर्केड','मैच-3','माहजोंग','क्विज़','लड़कियाँ','खेल','रेसिंग','ताश और याददाश्त','सुपर बबल शूटर','साहसिक','प्लेटफ़ॉर्म','2048','स्टिकमैन','शूटिंग']],
    ar: ['بوابة Game9K','كتالوج Game9K: ألعاب مجانية في المتصفح دون تثبيت.','🔍 ابحث عن لعبة...','مقالات','اختر الفئة','🎮 الألعاب التي لعبتها مؤخراً:','العب الآن','عرض المزيد ›','إغلاق','التمرير لليسار','التمرير لليمين','الصفحة السابقة','الصفحة التالية',['Game9K','ألغاز','تصويب الفقاعات','أركيد','مطابقة 3','ماجونغ','مسابقات','بنات','رياضة','سباق','ورق وذاكرة','فقاعات خارقة','مغامرة','منصات','2048','ستيكمان','تصويب']],
    fr: ['Portail Game9K','Le catalogue Game9K : des jeux gratuits dans le navigateur, sans installation.','🔍 Rechercher des jeux...','Articles','Choisir une catégorie','🎮 Joués récemment sur cette page :','JOUER','Voir plus ›','Fermer','Défiler à gauche','Défiler à droite','Page précédente','Page suivante',['Game9K','Puzzle','Bulles','Arcade','Match-3','Mahjong','Quiz','Filles','Sport','Course','Cartes et mémoire','Super bulles','Aventure','Plateforme','2048','Stickman','Tir']],
    pt: ['Portal Game9K','Catálogo Game9K: jogos grátis no navegador, sem instalação.','🔍 Buscar jogos...','Artigos','Selecione a categoria','🎮 Jogados recentemente nesta página:','JOGAR AGORA','Ver mais ›','Fechar','Rolar para a esquerda','Rolar para a direita','Página anterior','Próxima página',['Game9K','Quebra-cabeças','Atirador de bolhas','Arcade','Match-3','Mahjong','Quiz','Meninas','Esportes','Corrida','Cartas e memória','Super bolhas','Aventura','Plataforma','2048','Stickman','Tiro']],
    ru: ['Портал Game9K','Каталог Game9K: бесплатные игры в браузере без установки.','🔍 Поиск игр...','Статьи','Выберите категорию','🎮 Недавно сыгранные игры:','ИГРАТЬ','Показать ещё ›','Закрыть','Прокрутить влево','Прокрутить вправо','Предыдущая страница','Следующая страница',['Game9K','Головоломки','Шарики','Аркады','Три в ряд','Маджонг','Викторины','Для девочек','Спорт','Гонки','Карты и память','Супер шарики','Приключения','Платформеры','2048','Стикмен','Стрелялки']],
    ja: ['Game9K ポータル','Game9Kの無料ブラウザゲーム。インストール不要。','🔍 ゲームを検索...','記事','カテゴリを選択','🎮 最近遊んだゲーム：','今すぐプレイ','もっと見る ›','閉じる','左にスクロール','右にスクロール','前のページ','次のページ',['Game9K','パズル','バブルシューター','アーケード','マッチ3','麻雀','クイズ','ガールズ','スポーツ','レース','カードと記憶','スーパーバブル','アドベンチャー','プラットフォーム','2048','スティックマン','シューティング']],
    ko: ['Game9K 포털','Game9K에서 설치 없이 무료 브라우저 게임을 즐기세요.','🔍 게임 검색...','기사','카테고리 선택','🎮 최근 플레이한 게임:','지금 플레이','더 보기 ›','닫기','왼쪽으로 스크롤','오른쪽으로 스크롤','이전 페이지','다음 페이지',['Game9K','퍼즐','버블 슈터','아케이드','매치 3','마작','퀴즈','걸즈','스포츠','레이싱','카드와 기억력','슈퍼 버블','모험','플랫폼','2048','스틱맨','슈팅']],
    it: ['Portale Game9K','Il catalogo Game9K: giochi gratis nel browser, senza installazione.','🔍 Cerca tra i giochi...','Articoli','Seleziona la categoria','🎮 Ultimi giocati in questa pagina:','GIOCA ORA','Mostra di più ›','Chiudi','Scorri a sinistra','Scorri a destra','Pagina precedente','Pagina successiva',['Game9K','Puzzle','Sparabolle','Arcade','Match-3','Mahjong','Quizzz!','Girls','Sport','Giochi di corse','Carte e memory','Super bubble shot','Avventura','Platform','2048','Stickman','Sparatutto']]
  };
  const selector = document.getElementById('language-select');
  let lang = 'vi';
  try { const stored = localStorage.getItem('playcombo-language'); if (translations[stored]) lang = stored; } catch (_) {}
  const setText = (el, value) => { if (el && el.textContent !== value) el.textContent = value; };
  const setAttr = (el, name, value) => { if (el && el.getAttribute(name) !== value) el.setAttribute(name, value); };
  function apply() {
    const t = translations[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = t[0] + ' - Game9K';
    selector.value = lang;
    setText(document.getElementById('titolo-categoria-spc'), t[0]);
    setText(document.getElementById('intro-categoria-spc'), t[1]);
    setAttr(document.getElementById('campoRicerca'), 'placeholder', t[2]);
    setAttr(document.getElementById('campoRicerca'), 'aria-label', t[2]);
    setAttr(document.querySelector('.cerca-spc'), 'aria-label', t[2]);
    setAttr(document.querySelector('.cerca-spc'), 'title', t[2]);
    const categories = document.getElementById('select-categoria-spc');
    setAttr(categories, 'aria-label', t[4]);
    Array.from(categories.options).forEach(option => setText(option, option.value ? t[13][Number(option.dataset.translationIndex)] : t[4]));
    setText(document.querySelector('.titolo-recenti-spc'), t[5]);
    setText(document.getElementById('btn-avvia'), t[6]);
    document.querySelectorAll('.card-altro-spc').forEach(el => setText(el, t[7]));
    setAttr(document.querySelector('.pulsante-chiudi'), 'aria-label', t[8]);
    setAttr(document.getElementById('freccia-sx-recenti'), 'aria-label', t[9]);
    setAttr(document.getElementById('freccia-dx-recenti'), 'aria-label', t[10]);
    setAttr(document.getElementById('btn-precedente'), 'aria-label', t[11]);
    setAttr(document.getElementById('btn-successiva'), 'aria-label', t[12]);
    document.querySelectorAll('.riga-home-spc').forEach(row => {
      const title = row.querySelector('.riga-titolo-spc');
      const index = title && Number(title.dataset.categoryIndex);
      if (title && Number.isInteger(index)) setText(title, t[13][index]);
      row.querySelectorAll('.riga-freccia-spc').forEach((button, i) => setAttr(button, 'aria-label', t[9 + i]));
    });
  }
  selector.addEventListener('change', () => { lang = selector.value; try { localStorage.setItem('playcombo-language', lang); } catch (_) {} apply(); });
  apply();
  // Rows may be added later as they enter the viewport.
  new MutationObserver(apply).observe(document.querySelector('.griglia-riserva-spc'), { childList: true, subtree: true });
})();
