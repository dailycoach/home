import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { runInNewContext } from 'node:vm';

const root = path.resolve(process.cwd());
const canonicalBase = 'https://daily-coach-ing.com';
const defaultOgImage = `${canonicalBase}/nal/assets/images/nal-og.png`;
const args = process.argv.slice(2);
let requestedRoutes = null;
if (args.length) {
  const value = args.length === 2 && args[0] === '--routes' ? args[1]
    : args.length === 1 && args[0].startsWith('--routes=') ? args[0].slice(9) : '';
  if (!value) throw new Error('Usage: node scripts/generate-nal-pages.mjs [--routes /nal/,/nal/class/]');
  requestedRoutes = new Set(value.split(',').map((route) => route.trim()));
  for (const route of requestedRoutes) {
    if (!/^\/nal\/(?:[a-z0-9-]+\/)*$/.test(route)) throw new Error(`Invalid NAL route: ${route}`);
  }
}
const [{ programs }, { products }, { hosts }, { content }] = await Promise.all([
  readFile(path.join(root, 'nal/data/programs.json'), 'utf8').then(JSON.parse),
  readFile(path.join(root, 'nal/data/products.json'), 'utf8').then(JSON.parse),
  readFile(path.join(root, 'nal/data/hosts.json'), 'utf8').then(JSON.parse),
  readFile(path.join(root, 'nal/data/content.json'), 'utf8').then(JSON.parse)
]);
const nadaum = programs.find((item) => item.id === 'nadaum-self-management' && item.published === true);
const nadaumRoute = '/nal/class/nadaum-self-management/';
const nadaumOgImage = '/nal/assets/images/nadaum/nal_nadaum_2027_og.png';
const nadaumViews = new Map([['/nal/', 'home'], ['/nal/class/', 'feature'], [nadaumRoute, 'detail']]);
let nadaumRenderer;
if (nadaum && (!requestedRoutes || [...requestedRoutes].some((route) => nadaumViews.has(route)))) {
  const sandbox = { window: {} };
  runInNewContext(await readFile(path.join(root, 'nal/assets/js/nadaum.js'), 'utf8'), sandbox, { filename: 'nadaum.js', timeout: 1000 });
  nadaumRenderer = sandbox.window.NALNadaum;
  for (const method of ['home', 'feature', 'detail', 'card']) {
    if (typeof nadaumRenderer?.[method] !== 'function') throw new Error(`Missing NALNadaum.${method} renderer`);
  }
}

const pages = [
  {
    route: '/nal/', attrs: 'data-page="home"',
    title: '나다움으로 자기경영하기 | NAL · 날빛',
    description: '나답게 살겠다는 말, 이제 행동으로. 19–39세 청년을 위한 나다움 자기경영 클래스. 2027년 1월 3일(일) 시작, 월 2회 클래스와 2회 나눔 모임. 모든 회차 1회 10,000원, 단계별 12회 총 120,000원.',
    label: 'NAL CLASS', heading: '나답게 살겠다는 말,\n이제 행동으로.',
    copy: '배우고, 선택하고, 실행한 경험으로 나를 알아가는 1년.', schemaType: 'WebSite',
    ogTitle: '나답게 살겠다는 말, 이제 행동으로. | NAL',
    schemaName: 'NAL · 날빛',
    schemaDescription: '나다움으로 자기경영하기와 모임·전문 클래스·마음도구를 만나는 날빛 플랫폼.'
  },
  {
    route: '/nal/gather/', attrs: 'data-page="listing" data-collection="programs" data-type="gather"',
    title: '모임 | NAL GATHER · 날빛', description: 'NAL이 검토한 커뮤니티와 소모임을 주제와 방식에 따라 찾아보세요.',
    label: 'NAL GATHER', heading: '계속 만나며\n조금씩 달라지는 모임',
    copy: '정기·시즌·자유·온라인 모임을 현재 모집 상태와 함께 확인합니다.', schemaType: 'CollectionPage'
  },
  {
    route: '/nal/class/', attrs: 'data-page="listing" data-collection="programs" data-type="class"',
    title: '나다움 멤버십·코치양성과정·원데이클래스 | NAL CLASS · 날빛', description: '19–39세 청년을 위한 나다움 자기경영 멤버십부터 코치양성과정과 원데이클래스까지. 나에게 맞는 배움을 만나보세요.',
    label: 'NAL CLASS', heading: '배우고 실행하며,\n내 삶에서 현장까지',
    copy: '나다움을 찾아가는 1년 멤버십부터 원데이클래스와 코치양성과정까지. 나에게 맞는 배움을 만나보세요.', schemaType: 'CollectionPage'
  },
  {
    route: '/nal/shop/', attrs: 'data-page="listing" data-collection="products"',
    title: 'PDF 전자책·워크북 | NAL 마음도구 · 날빛', description: 'PDF 전자책부터 워크북·코칭도구까지, 미리보기와 상품별 이용범위를 확인하세요.',
    label: 'NAL MIND TOOLS', heading: 'PDF 전자책부터 워크북·코칭도구까지',
    copy: '무료 작은 책과 긍정문장 따라 쓰기 8권을 공개합니다. 자기이해·관계·실행·자기돌봄·일상의 기쁨·변화와 불확실성·실수와 자기존중·비교와 나의 기준을 14일씩 기록해 보세요. 결제와 로그인은 필요하지 않습니다.', schemaType: 'CollectionPage'
  },
  {
    route: '/nal/note/', attrs: 'data-page="listing" data-collection="content"',
    title: '콘텐츠 | NAL NOTE · 날빛', description: '마음, 관계, 모임 이야기와 감정·질문카드 활용법을 전하는 NAL 콘텐츠입니다.',
    label: 'NAL NOTE', heading: '읽고 끝나지 않는\n다음 경험의 기록',
    copy: '관심 주제에서 관련 모임과 실제로 사용할 도구까지 가볍게 이어집니다.', schemaType: 'CollectionPage'
  },
  {
    route: '/nal/host/', attrs: 'data-page="listing" data-collection="hosts"',
    title: '진행자 | NAL HOST · 날빛', description: 'NAL이 검토한 진행자와 그들이 운영하는 프로그램의 방식과 전문 영역을 확인하세요.',
    label: 'NAL HOST', heading: '자격보다 먼저\n어떻게 진행하는지',
    copy: '사람을 단정하지 않고 참여자의 선택권을 존중하는 진행자를 소개합니다.', schemaType: 'CollectionPage'
  },
  {
    route: '/nal/my/', attrs: 'data-page="my"',
    title: 'MY NAL | 날빛', description: '이 기기에서 찜한 모임과 상품, 최근 본 항목을 확인합니다.',
    label: 'MY NAL / LOCAL', heading: '내가 남겨둔\nNAL의 장면들',
    copy: '로그인 없이 이 기기에만 저장된 찜과 최근 본 항목을 확인할 수 있습니다.', schemaType: 'WebPage', noindex: true
  },
  {
    route: '/nal/search/', attrs: 'data-page="search"',
    title: '검색 | NAL · 날빛', description: 'NAL 모임, 클래스, 도구, 진행자와 콘텐츠를 검색합니다.',
    label: 'NAL SEARCH', heading: '지금 필요한 경험을\n한 번에 찾아보세요',
    copy: '주제, 프로그램, 도구 또는 진행자 이름으로 검색할 수 있습니다.', schemaType: 'SearchResultsPage', noindex: true
  }
];

const infoPages = [
  ['/nal/research/', 'research', '연구개발과 윤리', 'NAL RESEARCH', '인간의 코칭 경험과 AI의 분석 역량을 결합하는 NAL의 연구개발 철학, 근거 분류, 연구윤리와 검증 현황을 공개합니다.', false],
  ['/nal/notice/', 'notice', '공지사항', 'NAL NOTICE', '운영 공지는 확인된 내용만 게시합니다.', false],
  ['/nal/faq/', 'faq', '자주 묻는 질문', 'NAL FAQ', '신청·참여·도구 구매 전에 필요한 기준을 확인하세요.', false],
  ['/nal/partnership/', 'partnership', '입점·제휴 문의', 'NAL PARTNERSHIP', 'NAL의 큐레이션 기준에 맞는 프로그램·도구·콘텐츠 협업을 검토합니다.', false],
  ['/nal/policy/terms/', 'terms', '이용약관', 'NAL POLICY', '법적 검토와 운영자 정보 확정 후 정식 약관을 공개합니다.', true],
  ['/nal/policy/privacy/', 'privacy', '개인정보처리방침', 'NAL POLICY', '수집 항목과 처리 주체가 확정되기 전 개인정보 입력을 받지 않습니다.', true],
  ['/nal/policy/cancellation/', 'cancellation', '취소·환불 규정', 'NAL POLICY', '프로그램별 실제 조건과 판매 채널의 정책이 확정된 뒤 공개합니다.', true],
  ['/nal/policy/shipping/', 'shipping', '배송·다운로드 안내', 'NAL POLICY', '실물 상품의 배송과 PDF 전자책 등 디지털 상품의 제공 방식이 확정된 뒤 공개합니다.', true]
];

for (const [route, section, heading, label, copy, noindex] of infoPages) {
  pages.push({
    route, attrs: `data-page="info" data-section="${section}"`,
    title: `${heading} | NAL · 날빛`, description: copy, label, heading, copy,
    schemaType: section === 'faq' ? 'FAQPage' : 'WebPage', noindex
  });
}

const publicItems = (items) => items.filter((item) => item?.published === true);
const text = (item, ...keys) => keys.map((key) => item?.[key]).find((value) => typeof value === 'string' && value.trim()) || '상세 내용을 준비하고 있습니다.';

for (const item of publicItems(programs)) {
  const gather = item.type === 'gather';
  const label = gather ? 'NAL GATHER' : item.track === 'professional' ? 'NAL CLASS / 코치양성과정' : 'NAL CLASS';
  pages.push({
    route: `/nal/${gather ? 'gather' : 'class'}/${item.slug}/`,
    attrs: `data-page="detail" data-collection="programs" data-type="${item.type}" data-slug="${item.slug}"`,
    title: `${item.title} | ${label} · 날빛`,
    description: text(item, 'summary', 'description'),
    label, heading: item.title,
    copy: item.track === 'professional' ? `${item.duration || '전문 교육'} · 커리큘럼과 교육·개설 문의 안내` : '확정되지 않은 일정·가격·정원 정보는 공개하지 않습니다. 현재 등록 상태를 확인해 주세요.',
    schemaType: item.track === 'professional' ? 'Course' : 'WebPage',
    ogImage: item.coverImage,
    ogImageMobile: item.coverImageMobile,
    ogImageAlt: item.coverImageAlt || `${item.title} 대표 이미지`,
    ogImageWidth: 1600,
    ogImageHeight: 1000
  });
}

for (const item of publicItems(products)) {
  pages.push({
    route: `/nal/shop/${item.slug}/`,
    attrs: `data-page="detail" data-collection="products" data-slug="${item.slug}"`,
    title: `${item.title} | NAL 마음도구 · 날빛`,
    description: text(item, 'summary', 'description'),
    label: item.price === 0 && item.stockStatus === 'available' ? 'NAL · 날빛 작은 책 · 무료 스타터' : 'NAL 마음도구', heading: item.title,
    copy: item.price === 0 && item.stockStatus === 'available'
      ? `PDF · ${item.pageCount}쪽 · 무료 · 로그인과 결제 없이 바로 다운로드`
      : item.deliveryType === 'digital'
      ? '파일형식·페이지수·미리보기·다운로드·이용 범위는 확정된 내용만 공개합니다.'
      : '가격·재고·배송 정보는 확정된 내용만 공개합니다. 현재 등록 상태를 확인해 주세요.',
    schemaType: 'WebPage',
    product: item,
    ogImage: item.coverImage,
    ogImageAlt: item.coverImageAlt || `${item.title} 상품 비주얼 콘셉트`,
    ogImageWidth: item.price === 0 && item.deliveryType === 'digital' ? 756 : item.deliveryType === 'digital' ? 1200 : 1600,
    ogImageHeight: item.price === 0 && item.deliveryType === 'digital' ? 1110 : item.deliveryType === 'digital' ? 1600 : 1600
  });
}

pages.push({ route: '/nal/shop/item/', attrs: 'data-page="detail" data-collection="products"', title: '마음도구 상품 | NAL · 날빛', description: '등록된 마음도구의 상품정보와 미리보기, 구매 안내를 확인합니다.', label: 'NAL MIND TOOLS', heading: '마음도구 상품', copy: '상품 정보를 불러오는 중입니다.', schemaType: 'WebPage', noindex: true });

for (const item of publicItems(hosts)) {
  const heading = item.name.endsWith('코치') ? item.name : `${item.name} 코치`;
  pages.push({
    route: `/nal/host/${item.slug}/`,
    attrs: `data-page="detail" data-collection="hosts" data-slug="${item.slug}"`,
    title: `${heading} | NAL HOST · 날빛`,
    description: text(item, 'headline', 'bio'),
    label: 'NAL HOST', heading,
    copy: '진행 분야와 공개된 프로그램을 함께 확인할 수 있습니다.',
    schemaType: 'Person'
  });
}

for (const item of publicItems(content)) {
  pages.push({
    route: `/nal/note/${item.slug}/`,
    attrs: `data-page="detail" data-collection="content" data-slug="${item.slug}"`,
    title: `${item.title} | NAL NOTE · 날빛`,
    description: text(item, 'summary', 'body'),
    label: 'NAL NOTE', heading: item.title,
    copy: '확인된 원문과 관련 프로그램·도구를 연결합니다.',
    schemaType: 'Article'
  });
}

for (const page of pages) {
  if (!nadaum || !nadaumViews.has(page.route)) continue;
  page.nadaumView = nadaumViews.get(page.route);
  page.ogImage = nadaum.ogImage || nadaumOgImage;
  page.ogImageMobile = null;
  page.ogImageAlt = '나다움으로 자기경영하기 — 나답게 살겠다는 말, 이제 행동으로. 1월 3일 시작, 기독교적 관점의 청년 클래스';
  page.ogImageWidth = 1200;
  page.ogImageHeight = 630;
  if (page.route === nadaumRoute) {
    page.title = `${nadaum.title} | NAL 청년 자기경영 멤버십`;
    page.description = '19–39세 청년을 위한 단계별 자기경영 클래스. 깨달음·행동 선언과 실행·결과 자가평가. 2027년 1월 3일(일) 시작, 월 4회·회당 2시간. 모든 회차 1회 10,000원, 3개월·12회 단계 총 120,000원.';
    page.schemaType = 'Course';
  }
}

function describeCatalogItem(data, item, offerUrl) {
  if (item.stockStatus === "available" && item.price === 0 && item.fileFormat === "PDF") {
    data["@type"] = "Book";
    data.bookFormat = "https://schema.org/EBook";
    data.isAccessibleForFree = true;
    data.inLanguage = "ko-KR";
    if (Number.isInteger(item.pageCount) && item.pageCount > 0) data.numberOfPages = item.pageCount;
    if (item.author) data.author = item.author;
  } else if (offerUrl && Number.isFinite(item.price) && item.price > 0 && ["available", "inStock"].includes(item.stockStatus)) {
    data["@type"] = "Product";
    data.sku = item.id;
    data.brand = { "@type": "Brand", name: "NAL · 날빛" };
    data.offers = { "@type": "Offer", price: item.price, priceCurrency: "KRW", availability: "https://schema.org/InStock", url: offerUrl };
  } else {
    data["@type"] = "WebPage";
  }
}

function jsonLd(page) {
  const base = {
    '@context': 'https://schema.org',
    '@type': page.schemaType,
    name: page.schemaName || page.heading.replaceAll('\n', ' '),
    url: `${canonicalBase}${page.route}`,
    description: page.schemaDescription || page.description,
    isPartOf: {
      '@type': 'WebSite', name: '날빛', alternateName: 'NAL', url: `${canonicalBase}/nal/`
    }
  };
  if (page.ogImage) base.image = absoluteUrl(page.ogImage);
  if (page.product) describeCatalogItem(base, page.product, page.product.purchaseUrl ? absoluteUrl(page.product.purchaseUrl) : null);
  return JSON.stringify(base).replaceAll('<', '\\u003c');
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function itemRoute(collection, item) {
  if (collection === 'programs') return `/nal/${item.type}/${item.slug}/`;
  if (collection === 'products') return `/nal/shop/${item.slug}/`;
  if (collection === 'hosts') return `/nal/host/${item.slug}/`;
  return `/nal/note/${item.slug}/`;
}

function absoluteUrl(value) {
  if (!value) return defaultOgImage;
  try {
    return new URL(value, canonicalBase).href;
  } catch {
    return defaultOgImage;
  }
}

function fallbackImage(item, collectionName, eager = false) {
  if (!item?.coverImage) return '';
  const alt = item.coverImageAlt || `${item.title ?? item.name} 대표 이미지`;
  const isProgram = collectionName === 'programs';
  const isDigitalProduct = collectionName === 'products' && item.deliveryType === 'digital';
  const width = isProgram ? 1600 : isDigitalProduct ? 1200 : 1600;
  const height = isProgram ? 1000 : 1600;
  const image = `<img src="${escapeHtml(item.coverImage)}" alt="${escapeHtml(alt)}" width="${width}" height="${height}" loading="${eager ? 'eager' : 'lazy'}" decoding="async">`;
  if (!isProgram || !item.coverImageMobile) return image;
  return `<picture><source media="(max-width: 47.999rem)" srcset="${escapeHtml(item.coverImageMobile)}">${image}</picture>`;
}

function pageIntro(page, className = 'nal-page-intro') {
  return `<section class="${className}"><div class="nal-container"><p class="nal-eyebrow">${escapeHtml(page.label)}</p><h1>${escapeHtml(page.heading).split('\n').join('<br>')}</h1><p>${escapeHtml(page.copy)}</p></div></section>`;
}

const featuredOrder = (item) => Number.isFinite(item?.featuredOrder) ? item.featuredOrder : Number.MAX_SAFE_INTEGER;
const sortedFeatured = (items) => [...items].filter((item) => item.featured).sort((a, b) => featuredOrder(a) - featuredOrder(b) || String(a.title).localeCompare(String(b.title), 'ko'));
const digitalProduct = (item) => item.deliveryType === 'digital' || ['pdf', 'digital', 'pdfEbook', 'pdfWorkbook', 'digitalGuide'].includes(item.productType);

function snapshotCard(item, collection = 'programs') {
  const professional = item.track === 'professional';
  const type = collection === 'products' ? 'product' : item.type;
  const label = collection === 'products' ? 'NAL 마음도구' : professional ? 'NAL CLASS / 코치양성과정' : item.type === 'gather' ? 'NAL GATHER' : 'NAL CLASS';
  const price = professional ? '일정 · 신청 · 비용 개별 문의' : Number.isFinite(item.price) ? item.price === 0 ? '무료 PDF' : `${item.price.toLocaleString('ko-KR')}원` : '일정·참가비 확정 후 공개';
  return `<article class="nal-card nal-card--${type}${professional ? ' nal-card--professional' : ''}"><div class="nal-card__media">${fallbackImage(item, collection)}</div><div class="nal-card__body"><p class="nal-card__eyebrow">${label}</p><h3 class="nal-card__title"><a href="${itemRoute(collection, item)}">${escapeHtml(item.title)}</a></h3>${professional && item.educationCenter ? `<p class="nal-card__center">${escapeHtml(item.educationCenterRole || "교육모델·교재")} · ${escapeHtml(item.educationCenter)}</p>` : ""}<p class="nal-card__summary">${escapeHtml(item.summary)}</p><div class="nal-card__footer"><span class="nal-card__delivery">${escapeHtml(price)}</span><span aria-hidden="true">→</span></div></div></article>`;
}

function nadaumSnapshot(page) {
  if (!page.nadaumView) return null;
  if (!nadaumRenderer) throw new Error(`NALNadaum renderer was not loaded for ${page.route}`);
  if (page.nadaumView === 'detail') return nadaumRenderer.detail(nadaum);
  const existingPrograms = publicItems(programs).filter((item) => item.id !== nadaum.id);
  if (page.nadaumView === 'home') {
    const lifeControl = existingPrograms.find((item) => item.id === 'life-control-monthly-gather');
    const professional = sortedFeatured(existingPrograms.filter((item) => item.track === 'professional'))[0];
    const product = sortedFeatured(publicItems(products)).sort((a, b) => Number(digitalProduct(b)) - Number(digitalProduct(a)) || featuredOrder(a) - featuredOrder(b))[0];
    const cards = [lifeControl && snapshotCard(lifeControl), professional && snapshotCard(professional), product && snapshotCard(product, 'products')].filter(Boolean).join('');
    return `${nadaumRenderer.home(nadaum)}<section class="nal-section"><div class="nal-container"><p class="nal-eyebrow">MORE FROM NAL</p><h2>NAL에서 이어가는 다른 경험</h2><p>모임·전문 클래스·마음도구도 함께 만나보세요.</p><div class="card-grid">${cards}</div></div></section>`;
  }
  const classes = existingPrograms.filter((item) => item.type === 'class' && item.track !== 'membership');
  const professional = classes.filter((item) => item.track === 'professional');
  const general = classes.filter((item) => item.track !== 'professional');
  const professionalList = professional.length ? `<div class="nal-ft-listing-intro"><div><p class="nal-eyebrow">01 / COACH TRAINING</p><h2>배운 것을, 현장에서 쓰는 코칭으로.</h2><p>알아차림코칭센터와 프레이즈코칭센터의 교육모델을 토대로, 김철웅 코치가 진행하는 코치양성과정을 소개합니다. 교육내용과 참여 대상, 개설 문의를 확인하세요.</p></div><span class="nal-ft-listing-count">${String(professional.length).padStart(2, '0')} COURSES</span></div><div class="card-grid nal-ft-course-grid">${professional.map((item) => snapshotCard(item)).join('')}</div>` : '';
  const generalList = general.length ? `<div class="nal-ft-listing-intro nal-ft-listing-intro--general"><div><p class="nal-eyebrow">02 / ONE DAY & WORKSHOPS</p><h2>지금 내 삶에 맞는, 한 번의 경험.</h2></div></div><div class="card-grid">${general.map((item) => snapshotCard(item)).join('')}</div>` : '';
  return `${pageIntro(page, 'nal-page-hero')}<div class="nal-container">${nadaumRenderer.feature(nadaum)}</div><section class="nal-section nal-listing"><div class="nal-container">${professionalList}${generalList}</div></section>`;
}

function fallbackExtras(page) {
  if (page.route === '/nal/') {
    return `<section class="nal-section nal-static-fallback" aria-label="NAL 우선 런칭">
      <div class="nal-container">
        <div class="nal-grid nal-grid--three">
          <a class="nal-card nal-card--class" href="/programs/art-psychology-coaching/"><span>NAL CLASS</span><strong>미술심리코칭 6주 과정</strong></a>
          <a class="nal-card nal-card--gather" href="/nal/gather/flowing-river-coaches/"><span>NAL GATHER</span><strong>흐르는 강물처럼</strong></a>
          <a class="nal-card nal-card--product" href="/maeum-library/"><span>NAL READING</span><strong>마음서재 독서모임</strong></a>
        </div>
      </div>
    </section>`;
  }

  const collectionName = page.attrs.match(/data-collection="([^"]+)"/)?.[1];
  const pageType = page.attrs.match(/data-type="([^"]+)"/)?.[1];
  const slug = page.attrs.match(/data-slug="([^"]+)"/)?.[1];
  const collections = { programs, products, hosts, content };
  if (!collectionName || !collections[collectionName]) return '';

  if (page.attrs.includes('data-page="listing"')) {
    let items = publicItems(collections[collectionName]);
    if (pageType) items = items.filter((item) => item.type === pageType);
    if (!items.length) {
      return '<section class="nal-section nal-static-fallback"><div class="nal-container"><p class="nal-empty">현재 공개된 항목이 없습니다. 확인된 정보가 준비되면 이곳에 안내합니다.</p></div></section>';
    }
    return `<section class="nal-section nal-static-fallback" aria-label="공개 항목"><div class="nal-container"><ul class="nal-static-list">${items.map((item) => `<li><a href="${itemRoute(collectionName, item)}">${item.coverImage ? `<span class="nal-static-list__image">${fallbackImage(item, collectionName)}</span>` : ''}<strong>${escapeHtml(item.title ?? item.name)}</strong><span>${escapeHtml(item.summary ?? item.headline ?? item.description ?? '상세 준비 중')}</span></a></li>`).join('')}</ul></div></section>`;
  }

  if (page.attrs.includes('data-page="detail"') && slug) {
    const item = collections[collectionName].find((entry) => entry.slug === slug && entry.published);
    if (!item) return '';
    if (collectionName === 'programs' && item.track === 'professional') {
      const modules = Array.isArray(item.curriculum) ? item.curriculum : [];
      return `<section class="nal-section nal-static-fallback"><div class="nal-container nal-prose"><p>${escapeHtml(item.description)}</p>${item.educationCenter ? `<p><strong>${escapeHtml(item.educationCenterRole || "교육모델·교재")} 출처: ${escapeHtml(item.educationCenter)}</strong></p>` : ""}<p><strong>${escapeHtml(item.duration || '교육시간 개설 시 안내')}</strong></p><p>교육 일정 · 신청 기간 · 수강료: <strong>개별 문의</strong></p><h2>교육 커리큘럼</h2><ol>${modules.map((module) => `<li><strong>${escapeHtml(module.title)}</strong> — ${escapeHtml(module.detail)}</li>`).join('')}</ol>${item.accreditationNote ? `<h2>인정·수료 안내</h2><p>${escapeHtml(item.accreditationNote)}</p>` : ''}<p><a href="/nal/class/">NAL CLASS 전체 과정 보기</a></p></div></section>`;
    }
    const source = item.sourceUrl ? `<a class="nal-button nal-button--secondary" href="${escapeHtml(item.sourceUrl)}">확인된 원문 보기</a>` : '';
    const freePdf = collectionName === 'products' && item.price === 0 && item.stockStatus === 'available' && /^\/nal\/assets\/downloads\/free\/[a-z0-9-]+\.pdf$/.test(item.purchaseUrl || '');
    const otherFormats = freePdf ? (item.freeDownloads || [])
      .filter(option => option.url !== item.purchaseUrl && /^\/nal\/assets\/downloads\/free\/[a-z0-9-]+\.pdf$/.test(option.url))
      .map(option => `<a class="nal-button nal-button--ghost" href="${escapeHtml(option.url)}" download>${escapeHtml(option.label)} PDF 다운로드</a>`).join(" ") : "";
    const freeActions = freePdf ? `<p><strong>PDF · ${Number(item.pageCount) || 0}쪽 · 무료 · 개인 열람·인쇄 가능</strong></p><p><a class="nal-button nal-button--primary" href="${escapeHtml(item.purchaseUrl)}" download>무료 PDF 다운로드</a> <a class="nal-button nal-button--ghost" href="${escapeHtml(item.previewUrl || item.purchaseUrl)}" target="_blank" rel="noopener noreferrer">전체 PDF 읽기</a></p><p>회원가입과 결제 없이 받을 수 있습니다.</p>${otherFormats ? `<p>${otherFormats}</p>` : ""}` : '';
    const writingIds=['nal-positive-writing-14days','nal-positive-writing-02-relationships','nal-positive-writing-03-small-starts','nal-positive-writing-04-self-care','nal-positive-writing-05-small-joys','nal-positive-writing-06-changing-days','nal-positive-writing-07-self-respect','nal-positive-writing-08-my-own-pace'];
    const writingSeriesNav=collectionName==='products' && writingIds.includes(item.id)
      ? `<nav class="nal-positive-series nal-positive-series--detail" aria-label="긍정문장 따라 쓰기 시리즈"><div class="nal-container"><h2>긍정문장 따라 쓰기 · 8권 시리즈</h2><div class="nal-positive-series__items">${writingIds.map((id,i)=>{const book=products.find(p=>p.id===id&&p.published);return book ? `<a href="/nal/shop/${escapeHtml(book.slug)}/"${book.id===item.id?' aria-current="page"':''}><span>0${i+1}</span><strong>${escapeHtml(book.title)}</strong><small>무료 · 14일</small></a>`:'';}).join('')}</div></div></nav>`
      : '';
    return `<section class="nal-section nal-static-fallback"><div class="nal-container nal-prose">${item.coverImage ? `<figure class="nal-static-detail-image">${fallbackImage(item, collectionName, true)}</figure>` : ''}<p>${escapeHtml(item.summary ?? item.headline ?? item.description ?? '상세 준비 중')}</p>${source}${freeActions}</div></section>${writingSeriesNav}`;
  }
  return '';
}

function html(page) {
  const body = page.route === '/nal/research/' ? "<section class=\"nal-page-hero\"><div class=\"nal-container nal-container--narrow\"><p class=\"nal-eyebrow\">NAL RESEARCH / HUMAN × AI CO-DEVELOPMENT</p><h1>사람을 이해하는 일에,<br>기술을 더하다.</h1><p>AI-NATIVE · HUMAN-CENTERED · ETHICS-FIRST</p><p>NAL은 인간의 코칭 경험과 인공지능의 분석 역량을 결합해 자기이해 도구를 연구합니다. 더 깊은 이해를 위해 기술을 활용하고, 더 정직한 연구를 위해 그 과정을 공개합니다.</p></div></section>\n<section class=\"nal-section\" id=\"founder-story\" aria-labelledby=\"founder-story-title\"><div class=\"nal-container nal-container--narrow nal-prose\"><p class=\"nal-eyebrow\">FOUNDER'S STORY / 11 YEARS OF HUMAN RESEARCH</p><h2 id=\"founder-story-title\">인간을 연구해 온 11년,<br>기술로 그 가능성을 넓히다.</h2><p>2015년, 프로그래밍과 소프트웨어 엔지니어링에서 기술적 여정을 시작했습니다.</p><p>이후 11년간 제가 천착해 온 주제는 인간이해와 인간성장이었습니다.</p><p>사람은 어떻게 자신을 이해하는가. 무엇이 인간의 변화를 가능하게 하는가. 인간은 어떻게 자신만의 삶을 만들어가는가.</p><p>심리검사 전문가를 비롯한 다양한 심리 분야의 전문성을 쌓고, 수천 시간의 코칭과 연구를 이어오며 인간의 성장 가능성을 탐구해 왔습니다.</p><p>인공지능의 등장은 그동안 축적해 온 기술과 지식, 경험을 하나로 연결하는 새로운 가능성을 열어주었습니다.</p><h3>세 가지 전문성, 하나의 지향점.</h3><p>프로그래머로서 기술을 설계합니다.<br>심리 전문가로서 인간을 탐구합니다.<br>코치로서 인간의 성장을 돕습니다.</p><p>날(NAL)은 이 세 가지 전문성이 인공지능을 만나 탄생한 자기이해·자기성장 플랫폼입니다.</p><h3>인간을 연구하고, AI와 함께 개발합니다.</h3><p>인간에 관한 지식을 구조화하고, 프로그래밍 언어로 구현하며, 인공지능을 통해 연구와 개발의 가능성을 확장합니다.</p><p>AI의 활용을 숨기지 않습니다. 오히려 적극적으로 활용하고, 그 연구 방법과 개발 과정, 검증의 수준과 한계를 투명하게 공개합니다.</p><p>기술적 혁신과 연구윤리는 함께 발전해야 합니다. 기술은 인간을 규정하기 위해서가 아니라, 인간을 더욱 깊이 이해하기 위해 존재해야 합니다.</p><h3>기술의 진보가 인간의 성장으로.</h3><p>11년간 이어온 인간에 관한 연구는 이제 날이라는 이름으로 구현되고 있습니다.</p><p>자신을 이해하는 일이 삶을 선택하는 힘으로 이어지도록. 기술의 발전이 인간의 가능성을 확장하는 일이 되도록.</p><p>오늘도 인간을 연구하고, AI와 함께 개발하며, 날을 만들어갑니다.</p><p><strong>나다움으로 살아가는 사람들을 위해.</strong></p><p><strong>김철웅 · Founder of NAL</strong><br>Software Engineer &amp; Programmer<br>Psychological Assessment Specialist<br>Professional Coach</p></div></section>\n<section class=\"nal-section\" aria-label=\"NAL 연구개발 및 윤리 원칙\"><div class=\"nal-container nal-container--narrow nal-prose\"><p class=\"nal-eyebrow\">NAL RESEARCH / ETHICAL INTEGRITY</p><h2>01 / 인간과 AI의 역할</h2><p>인간 연구자는 개발 철학, 코칭 경험, 연구 방향과 윤리적 판단을 책임집니다. AI는 문헌 구조화, 문항 설계, 개념·편향 검토, 가상 응답 실험과 결과 해석 논리의 개선을 지원합니다. 최종 판단과 개발 책임은 인간에게 있습니다. NAL은 자체 개발 도구마다 실제 AI 참여 범위와 검증 현황을 구분해 공개하는 것을 원칙으로 합니다. 제휴·외부 개발 제품을 일괄적으로 AI 공동개발 제품이라고 표시하지 않습니다.</p><h2>02 / 연구윤리 일곱 가지</h2><ol><li><strong>투명성</strong> — AI의 개발 참여 범위와 한계를 공개합니다.</li><li><strong>책임성</strong> — 인간 연구책임자가 최종 판단을 내립니다.</li><li><strong>추적성</strong> — 개발 근거와 버전별 변경 이력을 관리합니다.</li><li><strong>진실성</strong> — 실제 참여자 자료와 AI 생성·모의 자료를 구분합니다.</li><li><strong>공정성</strong> — 연령, 성별, 종교, 생활환경에 따른 편향 위험을 검토합니다.</li><li><strong>개인정보 보호</strong> — 필요한 데이터만 수집하고 실제 처리 방식과 외부 AI 활용 여부를 제품별로 안내합니다.</li><li><strong>자기결정권</strong> — 점수와 유형으로 사람의 가치나 가능성을 단정하지 않습니다.</li></ol><h2>03 / 연구 근거를 구분합니다</h2><p>아래 E1–E5는 NAL의 자체 근거 분류이며 학술기관의 인증이나 검증 등급이 아닙니다. 각 범주의 자료가 확보된 경우에만 해당 근거를 공개합니다.</p><dl><dt><strong>E1 · 이론적 근거</strong></dt><dd>학술 문헌과 이론적 참조. 새로운 도구 자체의 타당도 입증과는 다릅니다.</dd><dt><strong>E2 · AI 분석 근거</strong></dt><dd>AI 문항 분석, 비판적 검토와 수정 제안. 독립된 인간 전문가의 평가가 아닙니다.</dd><dt><strong>E3 · 계산·모의 실험 근거</strong></dt><dd>가상 응답과 채점·해석 로직의 시험. 실제 사람의 심리측정 결과가 아닙니다.</dd><dt><strong>E4 · 인간 대상 실증 근거</strong></dt><dd>동의한 실제 참여자의 응답, 인지면접, 파일럿 및 통계 연구.</dd><dt><strong>E5 · 독립 검증 근거</strong></dt><dd>독립적인 전문가 검증 또는 재현 연구.</dd></dl><h2>04 / 연구 프로젝트 — NAL SELF-MAP 7</h2><p>김철웅 코치와 생성형 AI가 함께 개발하는 만 19–39세 청년 기질·성격 자기이해 도구입니다. 7개 차원과 112개 문항, 28개 후보 하위영역을 연구합니다. 기존 TCI 이론을 참고하지만 정식 TCI 검사와는 다른 독자 개발 도구입니다.</p><p><strong>확인된 연구 현황:</strong> 이론·문헌 정리(E1), AI 문항 예비 분석(E2) 자료가 있습니다. 실제 전문가 평가, 인간 대상 실증 연구, 신뢰도·타당도 및 규준은 확인된 최신 연구 기록에서 미확립 상태입니다. 가상 응답을 실제 응답으로 제시하지 않습니다.</p><p>결과는 자기이해와 코칭을 위한 탐색 자료이며 임상 진단, 표준화 심리검사, 치료 또는 선발 판단을 대신하지 않습니다.</p><h2>05 / AI 개발과 개인정보 처리는 다릅니다</h2><p>AI 공동개발 표시는 이용자의 응답이 자동으로 외부 AI에 전달된다는 뜻이 아닙니다. 실제 데이터의 수집 항목, 처리 주체, 외부 제공·AI 처리 여부, 보관 기간과 이용자 권리는 해당 서비스의 개인정보 안내에 따라 별도로 공개해야 합니다. 미확인 처리 방식은 보장하거나 단정하지 않습니다.</p><p><a href=\"/nal/policy/privacy/\">개인정보 안내 확인</a></p><p><small>연구개발 원칙 제정: 2026.12.10 · DAILYCOACHING × NAL</small></p><p><a class=\"nal-text-link\" href=\"/nal/\">NAL로 돌아가기 →</a></p></div></section>" : (nadaumSnapshot(page) ?? `${pageIntro(page)}\n${fallbackExtras(page)}`);
  const robots = page.noindex ? 'noindex,follow' : 'index,follow,max-image-preview:large';
  const socialImage = absoluteUrl(page.ogImage);
  const socialImageAlt = page.ogImageAlt || 'NAL 커뮤니티·원데이클래스·감정도구 플랫폼';
  const socialImageWidth = page.ogImageWidth || 1200;
  const socialImageHeight = page.ogImageHeight || 630;
  const preload = page.nadaumView === 'home' || page.nadaumView === 'detail'
    ? `\n  <link rel="preload" as="image" href="${escapeHtml(nadaum.heroImage)}" media="(min-width: 761px)" fetchpriority="high">\n  <link rel="preload" as="image" href="${escapeHtml(nadaum.heroImageMobile)}" media="(max-width: 760px)" fetchpriority="high">`
    : page.ogImage && !page.nadaumView
    ? `\n  <link rel="preload" as="image" href="${escapeHtml(page.ogImage)}"${page.ogImageMobile ? ` imagesrcset="${escapeHtml(page.ogImageMobile)} 900w, ${escapeHtml(page.ogImage)} 1600w" imagesizes="(max-width: 47.999rem) 100vw, 55vw"` : ''}>`
    : '';
  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="color-scheme" content="light">
  <meta name="theme-color" content="#F5F1E8">
  <meta name="robots" content="${robots}">
  <script>document.documentElement.classList.add('nal-js')</script>
  <script src="/nal/assets/js/theme.js"></script>
  <title>${escapeHtml(page.title)}</title>
  <meta name="description" content="${escapeHtml(page.description)}">
  <link rel="canonical" href="${canonicalBase}${page.route}">
  <link rel="icon" href="/nal/assets/images/nal-symbol.svg" type="image/svg+xml">
  <meta property="og:locale" content="ko_KR">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="날빛">
  <meta property="og:title" content="${escapeHtml(page.ogTitle || page.title)}">
  <meta property="og:description" content="${escapeHtml(page.ogDescription || page.description)}">
  <meta property="og:url" content="${canonicalBase}${page.route}">
  <meta property="og:image" content="${escapeHtml(socialImage)}">
  <meta property="og:image:width" content="${socialImageWidth}">
  <meta property="og:image:height" content="${socialImageHeight}">
  <meta property="og:image:alt" content="${escapeHtml(socialImageAlt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${escapeHtml(socialImage)}">
  <meta name="twitter:image:alt" content="${escapeHtml(socialImageAlt)}">
  <link rel="preload" href="/programs/art-psychology-coaching/assets/fonts/gowun-batang-700.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/nal/assets/css/nal.css?v=nal-ft-20261110">${page.route === '/nal/' || page.route === '/nal/class/' || page.route.includes('-professional/') ? '\n  <link rel="stylesheet" href="/nal/assets/css/nal-ft-editorial.css?v=nal-coach-training-20261110">' : ''}${page.nadaumView ? '\n  <link rel="stylesheet" href="/nal/assets/css/nadaum.css?v=nadaum-20261110">' : ''}${preload}${page.launch ? '\n  <link rel="stylesheet" href="/nal/assets/css/launch.css">' : ''}
  <script type="application/ld+json">${jsonLd(page)}</script>
  <script src="/nal/assets/js/product-routes.js?v=nal-positive-writing-v2-20261011" defer></script>
  <script src="/nal/assets/js/store.js?v=awareness-ladder-1" defer></script>
  <script src="/nal/assets/js/backend.js" defer></script>
  ${page.launch ? '<script src="/nal/assets/js/launch.js?v=awareness-ladder-1" defer></script>\n  ' : ''}${page.nadaumView ? '<script src="/nal/assets/js/nadaum.js?v=20270103" defer></script>\n  ' : ''}<script src="/nal/assets/js/app.js?v=nal-coach-training-20261110" defer></script>
</head>
<body ${page.attrs}>
  <a class="nal-skip-link" href="#main-content">본문으로 바로가기</a>
  <div data-site-header></div>
  <main id="main-content" data-page-root tabindex="-1">
${body}
  </main>
  ${page.route === '/nal/' ? "<aside class=\"nal-section\" aria-labelledby=\"nal-research-heading\"><div class=\"nal-container\"><div class=\"nal-container--narrow\"><p class=\"nal-eyebrow\">NAL / FOUNDER'S STORY · HUMAN × AI</p><h2 id=\"nal-research-heading\">인간을 연구해 온 11년,<br>기술로 그 가능성을 넓히다.</h2><p>프로그래밍과 소프트웨어 엔지니어링, 심리검사 전문성, 코칭의 경험을 연결합니다. 김철웅이 AI와 함께 만들어가는 자기이해·자기성장 플랫폼, 날(NAL)입니다.</p><p>기술을 설계하고, 인간을 연구하며, 성장을 구현합니다. AI를 적극적으로 활용하고 그 연구 과정과 근거, 한계를 투명하게 공개합니다.</p><p><a class=\"nal-text-link\" href=\"/nal/research/#founder-story\">창립자 이야기와 연구개발 철학 보기 →</a></p></div></div></aside>" : ''}
  <div data-mobile-cta></div>
  <div data-site-footer></div>
  <div class="nal-toast" data-toast role="status" aria-live="polite" aria-atomic="true"></div>
  <noscript><p class="nal-noscript">${page.nadaumView ? '클래스 안내와 문의 링크를 이용할 수 있습니다. 검색·필터 기능은 JavaScript를 켜면 사용할 수 있습니다.' : page.product?.price === 0 && page.product?.purchaseUrl ? `<a href="${escapeHtml(page.product.purchaseUrl)}" download>무료 PDF 다운로드</a>` : "NAL의 목록과 상세 정보를 보려면 브라우저에서 JavaScript를 사용해 주세요."}</p></noscript>
</body>
</html>
`;
}

const uniqueRoutes = new Set();
for (const page of pages) {
  if (uniqueRoutes.has(page.route)) throw new Error(`Duplicate NAL route: ${page.route}`);
  uniqueRoutes.add(page.route);
}
if (requestedRoutes) {
  for (const route of requestedRoutes) {
    if (!uniqueRoutes.has(route)) throw new Error(`Unknown or unpublished NAL route: ${route}`);
  }
}
const selectedPages = requestedRoutes ? pages.filter((page) => requestedRoutes.has(page.route)) : pages;
for (const page of selectedPages) {
  const file = path.join(root, page.route.replace(/^\//, ''), 'index.html');
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, html(page), 'utf8');
}

// Remove only previously generated product pages that are no longer public.
// Other NAL pages and assets remain under their existing generators.
let previous = { schemaVersion: '1.2', routes: [] };
try {
  previous = JSON.parse(await readFile(path.join(root, 'nal/data/routes.json'), 'utf8'));
  for (const entry of requestedRoutes ? [] : previous.routes || []) if (/^\/nal\/shop\/[a-z0-9-]+\/$/.test(entry.path) && !uniqueRoutes.has(entry.path)) {
    await rm(path.join(root, entry.path.slice(1), 'index.html'), { force: true });
  }
} catch (error) { if (error.code !== 'ENOENT') throw error; }

await mkdir(path.join(root, 'nal/data'), { recursive: true });
const routeUpdates = selectedPages.map((page) => ({
  path: page.route, title: page.title, description: page.description, indexable: !page.noindex
}));
const routeEntries = new Map((requestedRoutes ? previous.routes : []).map((entry) => [entry.path, entry]));
for (const entry of routeUpdates) routeEntries.set(entry.path, entry);
await writeFile(
  path.join(root, 'nal/data/routes.json'),
  `${JSON.stringify({
    schemaVersion: '1.2',
    routes: [...routeEntries.values()]
  }, null, 2)}\n`,
  'utf8'
);

console.log(`Generated ${selectedPages.length} NAL pages from published data${requestedRoutes ? ' (selected routes only)' : ''}.`);
if (!requestedRoutes) await writeFile(path.join(root, 'nal/assets/js/product-routes.js'), `globalThis.NALProductRoutes = Object.freeze(${JSON.stringify(publicItems(products).map(p => p.slug))});\n`);
