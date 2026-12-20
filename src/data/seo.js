import content from './content.json' with { type: 'json' };
import { projects } from './projects.js';

// Metadata only: this module must never produce visible page copy or client code.
export const SITE_URL = 'https://clementbertrandportfolio.store';
const absolute = path => new URL(path, SITE_URL).href;
export const canonicalPath = path => {
  const clean = new URL(path, SITE_URL).pathname.replace(/\/index\.html$/, '/');
  return clean === '/' ? '/' : clean.replace(/\/+$/, '') + '/';
};
export const identity = {
  '@type': 'Person', '@id': absolute('/#person'), name: 'Clément Bertrand',
  givenName: 'Clément', familyName: 'Bertrand', alternateName: 'Clement Bertrand',
  url: absolute('/'), image: absolute('/images/projects/v2/c83ccdbd-9b5e-4355-95d6-6fcce41370a2.png'),
  description: 'Clément Bertrand, étudiant en BUT Métiers du Multimédia et de l’Internet à l’IUT Nord Franche-Comté, développe des projets audiovisuels, de cinéma, de création 3D, de musique et de design graphique.',
  knowsAbout: ['Réalisation audiovisuelle', 'Cinéma', 'Création 3D', 'Composition musicale', 'Sound design', 'Design graphique'],
  affiliation: { '@type': 'CollegeOrUniversity', name: 'IUT Nord Franche-Comté' },
  address: { '@type': 'PostalAddress', addressCountry: 'FR' },
  // These are the owner's existing public contact links, never guessed handles.
  sameAs: content.contact.filter(item => ['instagram','linkedin'].includes(item.id)).map(item => item.href),
};
const descriptions = {
  sull: 'SULL, projet de plateforme de cinéma et de VOD présenté par Clément Bertrand : découverte de films, communauté, conception UX/UI et expérience immersive.',
  sparky: 'Sparky, robot 3D animé et projet d’intelligence artificielle de Clément Bertrand : modélisation, animation et interaction avec son environnement.',
  ebene: 'ÉBÈNE, projet de lunettes artisanales en bois de Clément Bertrand : identité visuelle, design produit, modélisation 3D et interface de personnalisation.',
  'derriere-le-prompt': 'Derrière le prompt, projet de Clément Bertrand : une datavisualisation interactive sur l’impact environnemental des intelligences artificielles.',
  reflections: 'Reflections, deux affiches Star Wars de Clément Bertrand : Dark Vador et Yoda, composition visuelle, modélisation 3D et éclairage cinématographique.',
  'mlj-studio': 'MLJ Studio, projet de studio créatif présenté par Clément Bertrand : réalisation audiovisuelle, courts métrages, composition musicale et écriture.',
  void: 'VOID, créature horrifique imaginée et modélisée en 3D par Clément Bertrand : character design, sculpture numérique et projet d’animation.',
  'we-heard-you': 'WE HEARD YOU, court métrage et expérience transmédia présenté par Clément Bertrand : musique, contact extraterrestre et found footage. Production MLJ Studio.',
};
const labels = {sull:'Cinéma et UX/UI',sparky:'Robot 3D animé',ebene:'Design et 3D','derriere-le-prompt':'Datavisualisation',reflections:'Affiches et création 3D','mlj-studio':'Projet de studio audiovisuel',void:'Créature et sculpture 3D','we-heard-you':'Court métrage et transmédia'};
const previews = {
  sull:{imageWidth:1440,imageHeight:662,image:'/project-orbit/assets/poster.jpg',imageAlt:'SULL — projet de plateforme de cinéma présenté par Clément Bertrand'},
  sparky:{imageWidth:1280,imageHeight:606,image:'/project-orbit/assets/sparky/poster.jpg',imageAlt:'Sparky — robot 3D animé de Clément Bertrand'},
  'we-heard-you':{imageWidth:1280,imageHeight:720,image:'/project-orbit/assets/we-heard-you/poster.jpg',imageAlt:'WE HEARD YOU — image du court métrage, production MLJ Studio'},
};
export const seoPages = {
  '/': {title:'Clément Bertrand — Portfolio | Audiovisuel, 3D et Musique',description:'Clément Bertrand, étudiant en BUT MMI à l’IUT Nord Franche-Comté : découvrez ses projets de réalisation audiovisuelle, création 3D et composition musicale.',type:'ProfilePage',label:'Accueil'},
  '/experience/':{title:'Clément Bertrand — Portfolio immersif en 3D',description:'Explorez le portfolio 3D de Clément Bertrand : une ville interactive et un voyage vers ses projets de cinéma, audiovisuel, design et musique.',label:'Expérience 3D'},
  '/saturne/':{title:'Clément Bertrand — Projets créatifs autour de Saturne',description:'Découvrez les projets audiovisuels, graphiques et 3D de Clément Bertrand dans la scène interactive de Saturne, au cœur de son portfolio immersif.',label:'Saturne'},
  '/contact/':{title:'Clément Bertrand — Contact | Audiovisuel, 3D et musique',description:'Contactez Clément Bertrand pour échanger sur une opportunité, un stage ou un projet de réalisation audiovisuelle, création 3D ou composition musicale.',type:'ContactPage',label:'Contact'},
  '/musiques/':{title:'Clément Bertrand — Composition musicale et sound design',description:'Écoutez les compositions musicales de Clément Bertrand dans son studio interactif : Encounters, Close to me, Alone again et Night trip.',type:'CollectionPage',label:'Studio musical'},
  '/mentions-legales/':{title:'Clément Bertrand — Mentions légales et confidentialité',description:'Informations légales du portfolio de Clément Bertrand : édition, hébergement, crédits des créations, données personnelles et formulaire de contact.',label:'Mentions légales'},
  ...Object.fromEntries(projects.map(p=>['/projets/'+p.slug+'/',{title:`Clément Bertrand — ${p.title} | ${labels[p.slug]||'Projet créatif'}`,description:descriptions[p.slug]||p.description,label:p.title,project:p,...previews[p.slug]}])),
};
export const indexablePaths = Object.keys(seoPages);
const ref = id => ({'@id':id});

export function getSeo(pathname, fallback={}) {
  const path = canonicalPath(pathname), entry = seoPages[path];
  const noindex = !!fallback.noindex || !entry;
  const title = entry?.title || fallback.title || 'Clément Bertrand — Portfolio';
  const description = entry?.description || fallback.description || seoPages['/'].description;
  const image = entry?.image || fallback.image || '/og-image.jpg';
  const imageWidth = entry?.imageWidth || (image === '/og-image.jpg' ? 1200 : undefined);
  const imageHeight = entry?.imageHeight || (image === '/og-image.jpg' ? 630 : undefined);
  const url = absolute(path);
  const imageAlt = entry?.imageAlt || 'Clément Bertrand — Portfolio audiovisuel, 3D et musique';
  const personId = identity['@id'], websiteId = absolute('/#website'), pageId=url+'#webpage';
  const imageId=url+'#primaryimage';
  const imageNode={'@type':'ImageObject','@id':imageId,contentUrl:absolute(image),url:absolute(image),caption:imageAlt,...(imageWidth ? {width:imageWidth,height:imageHeight} : {})};
  const page={'@type':entry?.type || 'WebPage','@id':pageId,url,name:title,description,inLanguage:'fr-FR',isPartOf:ref(websiteId),about:ref(personId),publisher:ref(personId),primaryImageOfPage:ref(imageId)};
  const graph=[identity,{'@type':'WebSite','@id':websiteId,url:absolute('/'),name:'Clément Bertrand — Portfolio',inLanguage:['fr-FR','en'],publisher:ref(personId),about:ref(personId)},page,imageNode];
  if(path==='/') page.mainEntity=ref(personId);
  if(entry?.project){
    const p=entry.project,workId=url+'#work';
    const work={'@type':p.slug==='we-heard-you'?'Movie':'CreativeWork','@id':workId,name:p.title,url,description,inLanguage:'fr-FR',mainEntityOfPage:ref(pageId),image:ref(imageId),keywords:p.skills};
    // Film and several case studies are collaborative: no invented sole-author or director credit.
    if (['void','reflections'].includes(p.slug)) work.creator=ref(personId);
    else work.contributor=ref(personId);
    page.mainEntity=ref(workId);
    if(p.slug==='we-heard-you'){
      work.sameAs='https://youtu.be/eCKU6Ym00hA';
      work.producer={'@type':'Organization','@id':absolute('/projets/mlj-studio/#studio'),name:'MLJ Studio',url:absolute('/projets/mlj-studio/')};
    }
    graph.push(work);
  }
  if(path==='/musiques/'){
    const tracks=[['encounters','Encounters'],['close-to-me','Close to me'],['alone-again','Alone again'],['night-trip','Night trip']];
    page.mainEntity=tracks.map(([slug])=>ref(url+'#'+slug));
    for(const [slug,name] of tracks) graph.push({'@type':'MusicRecording','@id':url+'#'+slug,name,url,recordingOf:{'@type':'MusicComposition','@id':url+'#composition-'+slug,name,composer:ref(personId)},isPartOf:ref(pageId),audio:{'@type':'AudioObject','@id':url+'#audio-'+slug,name,contentUrl:absolute('/audio/'+slug+'.mp3'),encodingFormat:'audio/mpeg'}});
  }
  if(entry && path!=='/'){
    const crumbs=[{'@type':'ListItem',position:1,name:'Accueil',item:absolute('/')}];
    if(entry.project) crumbs.push({'@type':'ListItem',position:2,name:'Projets',item:absolute('/#project-orbit')});
    crumbs.push({'@type':'ListItem',position:crumbs.length+1,name:entry.label,item:url});
    const id=url+'#breadcrumb';page.breadcrumb=ref(id);graph.push({'@type':'BreadcrumbList','@id':id,itemListElement:crumbs});
  }
  return {title,description,canonical:url,imageUrl:absolute(image),imageAlt,imageWidth,imageHeight,noindex,graph:noindex?null:{'@context':'https://schema.org','@graph':graph}};
}
