'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import AccountMenu from '../account/AccountMenu.jsx';
import AddToBagButton from '../cart/AddToBagButton.jsx';
import BagButton from '../cart/BagButton.jsx';
import SectionIcon from './SectionIcon.jsx';
import { SECTIONS } from '../../data/sections.js';
import { PRODUCTS } from '../../data/products.js';
import { SHOTS } from '../../features/products/product-images.js';
import { state } from '../../site/state.js';
import { reduce } from '../../utils/media.js';

const MAIN_LINKS = SECTIONS.filter(({ id }) => ['products', 'benefits', 'process', 'science'].includes(id));
const pad = (value) => String(value).padStart(2, '0');

export default function HomeHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [dockOpen, setDockOpen] = useState(false);
  const [dockSettled, setDockSettled] = useState(false);
  const [dockPeek, setDockPeek] = useState(false);
  const [dockOff, setDockOff] = useState(false);
  const [touch, setTouch] = useState(false);
  const [menuImagesReady, setMenuImagesReady] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [greenTone, setGreenTone] = useState(false);
  const [activeSection, setActiveSection] = useState('home');
  const [featuredIndex, setFeaturedIndex] = useState(1);
  const [indicatorY, setIndicatorY] = useState(0);
  const [menuOrigin, setMenuOrigin] = useState({ x: '40px', y: '50%' });
  const dockRef = useRef(null);
  const menuButtonRef = useRef(null);
  const foldTimer = useRef(0);
  const settleTimer = useRef(0);
  const peekTimer = useRef(0);
  const wasOpen = useRef(false);
  const previousSection = useRef('home');
  const pageDark = useRef(false);
  const dockOpenRef = useRef(false);
  const activeSectionRef = useRef(activeSection);
  activeSectionRef.current = activeSection;

  const placeIndicator = useCallback(() => {
    const activeLink = dockRef.current?.querySelector(`[data-sec="${activeSectionRef.current}"]`);
    if (activeLink) setIndicatorY(activeLink.parentElement.offsetTop);
  }, []);

  const unfold = useCallback(
    (open) => {
      window.clearTimeout(foldTimer.current);
      if (open === dockOpenRef.current) return;
      dockOpenRef.current = open;
      window.clearTimeout(settleTimer.current);
      setDockOpen(open);
      setDockSettled(false);
      setDockPeek(false);
      if (open) {
        settleTimer.current = window.setTimeout(() => {
          setDockSettled(true);
          window.requestAnimationFrame(placeIndicator);
        }, 560);
        window.requestAnimationFrame(placeIndicator);
      }
    },
    [placeIndicator]
  );

  const toggleMenu = () => {
    if (touch && !dockOff && !wasOpen.current && !menuOpen) {
      wasOpen.current = true;
      unfold(true);
      return;
    }

    wasOpen.current = false;
    unfold(false);
    const nextOpen = !menuOpen;
    if (nextOpen) {
      const rect = menuButtonRef.current?.getBoundingClientRect();
      if (rect) {
        setMenuOrigin({
          x: `${Math.round(rect.left + rect.width / 2)}px`,
          y: `${Math.round(rect.top + rect.height / 2)}px`
        });
      }
    }
    setMenuOpen(nextOpen);
  };

  useEffect(() => {
    const small = window.matchMedia('(max-width: 1180px), not all and (hover: hover) and (pointer: fine)');
    const coarse = window.matchMedia('(hover:hover) and (pointer:fine)');
    const sync = () => {
      setDockOff(small.matches);
      setTouch(!coarse.matches);
      unfold(false);
    };
    sync();
    small.addEventListener?.('change', sync);
    coarse.addEventListener?.('change', sync);
    return () => {
      small.removeEventListener?.('change', sync);
      coarse.removeEventListener?.('change', sync);
    };
  }, [unfold]);

  useEffect(() => {
    document.documentElement.classList.toggle('menu-open', menuOpen);
    if (menuOpen) state.lenis?.stop();
    else state.lenis?.start();
    return () => document.documentElement.classList.remove('menu-open');
  }, [menuOpen]);

  useEffect(() => {
    if (menuOpen) setMenuImagesReady(true);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen || reduce) return undefined;
    const timer = window.setInterval(() => {
      setFeaturedIndex((index) => (index + 1) % PRODUCTS.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [menuOpen]);

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, []);

  useEffect(() => {
    if (!dockOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!dockRef.current?.contains(event.target)) unfold(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [dockOpen, unfold]);

  useEffect(() => {
    const handlePage = (event) => {
      const detail = event.detail || {};
      if (SECTIONS.some(({ id }) => id === detail.id)) setActiveSection(detail.id);
      pageDark.current = detail.theme === 'green';
      updateTone();
    };
    let frame = 0;
    const updateTone = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const footerTop = document.querySelector('footer')?.getBoundingClientRect().top ?? Infinity;
        setScrolled(window.scrollY > 40);
        setGreenTone(pageDark.current || footerTop < window.innerHeight * 0.5);
      });
    };
    window.addEventListener('tl:page', handlePage);
    window.addEventListener('scroll', updateTone, { passive: true });
    window.addEventListener('resize', updateTone);
    updateTone();
    return () => {
      window.removeEventListener('tl:page', handlePage);
      window.removeEventListener('scroll', updateTone);
      window.removeEventListener('resize', updateTone);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    placeIndicator();
    if (previousSection.current !== activeSection && !menuOpen) {
      setDockPeek(true);
      window.clearTimeout(peekTimer.current);
      peekTimer.current = window.setTimeout(() => setDockPeek(false), 1600);
    }
    previousSection.current = activeSection;
  }, [activeSection, menuOpen, placeIndicator]);

  useEffect(
    () => () => {
      window.clearTimeout(foldTimer.current);
      window.clearTimeout(settleTimer.current);
      window.clearTimeout(peekTimer.current);
    },
    []
  );

  const dockClass = [
    'dock',
    dockOpen && 'open',
    dockSettled && 'settled',
    dockPeek && 'peek',
    dockOff && 'dock-off',
    touch && 'touch',
    greenTone && 't-green'
  ]
    .filter(Boolean)
    .join(' ');
  const navClass = ['nav', scrolled && 'scrolled', greenTone && 't-green'].filter(Boolean).join(' ');
  const menuClass = `menu${menuOpen ? ' open' : ''}`;
  const menuButton = (
    <button
      ref={menuButtonRef}
      className="dock-menu"
      id="dockMenu"
      type="button"
      aria-label={menuOpen ? 'Close menu' : 'Open menu'}
      aria-expanded={menuOpen}
      aria-controls="menu"
      onPointerDown={() => {
        wasOpen.current = dockOpen;
      }}
      onClick={toggleMenu}
    >
      <svg className="dm-ring" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="18.5" pathLength={100} />
        <circle cx="20" cy="20" r="18.5" pathLength={100} />
      </svg>
      <span className="dm-ic" aria-hidden="true">
        <i />
        <i />
      </span>
    </button>
  );
  const featuredProduct = PRODUCTS[featuredIndex];

  return (
    <>
      <nav
        ref={dockRef}
        className={dockClass}
        id="dock"
        aria-label="Sections"
        onMouseEnter={() => {
          if (!touch) unfold(true);
        }}
        onMouseLeave={() => {
          if (!touch) foldTimer.current = window.setTimeout(() => unfold(false), 380);
        }}
        onFocus={() => unfold(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            foldTimer.current = window.setTimeout(() => unfold(false), 200);
          }
        }}
      >
        {!dockOff && menuButton}
        <div className="dock-cur" aria-hidden="true">
          <span id="dockCur" data-no={pad(Math.max(1, SECTIONS.findIndex(({ id }) => id === activeSection) + 1))}>
            {SECTIONS.find(({ id }) => id === activeSection)?.name || 'Home'}
          </span>
        </div>
        <div className="dock-more">
          <div>
            <span className="dock-sep" aria-hidden="true" />
            <div className="dock-track">
              <span className="dock-ind" id="dockInd" aria-hidden="true" style={{ transform: `translateY(${indicatorY}px)` }} />
              <ol className="dock-list" id="dockList">
                {SECTIONS.map((section, index) => (
                  <li key={section.id} style={{ '--i': index }}>
                    <a
                      className={activeSection === section.id ? 'on' : ''}
                      href={`#${section.id}`}
                      data-sec={section.id}
                      aria-label={section.name}
                      aria-current={activeSection === section.id ? 'location' : undefined}
                      tabIndex={dockOpen ? 0 : -1}
                      onClick={() => {
                        foldTimer.current = window.setTimeout(() => unfold(false), touch ? 250 : 600);
                      }}
                    >
                      <SectionIcon id={section.id} />
                      <b>{section.name}</b>
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </nav>

      <div
        className={menuClass}
        id="menu"
        aria-hidden={!menuOpen}
        style={{ '--ox': menuOrigin.x, '--oy': menuOrigin.y }}
        onClick={(event) => {
          if (event.target.closest('a')) setMenuOpen(false);
        }}
      >
        <div className="menu-bg" aria-hidden="true">
          <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
            <path d="M-60 700C200 520 520 560 620 700s-40 300-260 260S80 640 420 470s700-260 900-80 260 360 200 520" />
          </svg>
          <span className="logo-em menu-mark" />
        </div>
        <div className="menu-in">
          <div className="menu-top">
            <a className="brand" href="#home">
              <span className="logo-em" aria-hidden="true" />
              <span className="logo-word" role="img" aria-label="TranzLife Biosciences" />
            </a>
            <button className="menu-x" id="menuX" type="button" onClick={() => setMenuOpen(false)}>
              Close <i aria-hidden="true">×</i>
            </button>
          </div>
          <ol className="menu-list" id="menuList">
            {SECTIONS.map((section, index) => (
              <li key={section.id} className={activeSection === section.id ? 'on' : ''} data-sec={section.id} style={{ '--i': index }}>
                <a href={`#${section.id}`}>
                  <span className="mi-no">{pad(index + 1)}</span>
                  <span className="mi-name">{section.name}</span>
                  <span className="mi-sub">{section.sub}</span>
                </a>
              </li>
            ))}
          </ol>
          <aside className="menu-side">
            <div className="mf">
              <div className="mf-img" id="mfImg">
                {menuImagesReady && PRODUCTS.map((product, index) => (
                  <img
                    key={product.id}
                    className={featuredIndex === index ? 'on' : ''}
                    src={SHOTS[product.id]}
                    alt={product.name}
                    decoding="async"
                  />
                ))}
              </div>
              <div className="mf-row">
                <div>
                  <p className="k" id="mfNo">Product {featuredProduct.no} · {featuredProduct.tag}</p>
                  <h3 id="mfName">{featuredProduct.name}</h3>
                </div>
                <AddToBagButton key={featuredProduct.id} id="mfAdd" product={featuredProduct} />
              </div>
            </div>
            <div className="menu-note">
              <p className="hand">
                Innovating life
                <br />
                beyond limits
              </p>
              <a href="#contact" className="menu-contact">
                Say hello →
              </a>
            </div>
          </aside>
        </div>
      </div>

      <header className={navClass} id="nav">
        <a className="brand" href="#home" aria-label="TranzLife Biosciences home">
          <span className="logo-em" aria-hidden="true" />
          <span className="logo-word" aria-hidden="true" />
        </a>
        <nav className="nav-pills" aria-label="Main">
          {MAIN_LINKS.map((section) => (
            <a
              key={section.id}
              className={activeSection === section.id ? 'on' : ''}
              href={`#${section.id}`}
              data-sec={section.id}
              aria-current={activeSection === section.id ? 'location' : undefined}
            >
              {section.name === 'Pipeline' ? 'Process' : section.name}
            </a>
          ))}
        </nav>
        <div className="nav-act">
          {dockOff && menuButton}
          <AccountMenu />
          <BagButton />
          <a className="pill" href="#shop">
            <i aria-hidden="true">↗</i>
            <b>Shop all</b>
          </a>
        </div>
      </header>
    </>
  );
}
