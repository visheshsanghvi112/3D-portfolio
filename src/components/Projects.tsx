import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  MdArrowOutward,
  MdArrowBack,
  MdFilterList,
  MdSearch,
  MdSearchOff,
  MdGridView,
  MdViewAgenda,
  MdKeyboardArrowUp,
} from "react-icons/md";
import { allProjects } from "../data/projects";
import "./styles/Projects.css";

const CATEGORIES = ["All", ...new Set(allProjects.map((p) => p.category))];

const CATEGORY_COUNTS = allProjects.reduce<Record<string, number>>((acc, project) => {
  acc[project.category] = (acc[project.category] ?? 0) + 1;
  return acc;
}, {});

const Projects = () => {
  const gridRef = useRef<HTMLDivElement>(null);
  const filtersRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const showBackToTopRef = useRef(false);
  const tiltRafMapRef = useRef(new WeakMap<HTMLElement, number>());
  const canHoverRef = useRef<boolean | null>(null);

  const [filter, setFilter] = useState("All");
  const [isLoaded, setIsLoaded] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "masonry">("masonry");
  const [showBackToTop, setShowBackToTop] = useState(false);
  const deferredSearchQuery = useDeferredValue(searchQuery);

  const filteredProjects = useMemo(() => {
    const query = deferredSearchQuery.trim().toLowerCase();
    return allProjects.filter((p) => {
      const matchesCategory = filter === "All" || p.category === filter;
      const matchesSearch =
        query === "" ||
        p.title.toLowerCase().includes(query) ||
        p.description.toLowerCase().includes(query) ||
        p.tools.toLowerCase().includes(query) ||
        p.category.toLowerCase().includes(query) ||
        (p.type?.toLowerCase().includes(query) ?? false);
      return matchesCategory && matchesSearch;
    });
  }, [filter, deferredSearchQuery]);

  const updateScrollUI = useCallback(() => {
    const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
    const progress = totalHeight > 0 ? Math.min(1, Math.max(0, window.scrollY / totalHeight)) : 0;

    if (progressBarRef.current) {
      progressBarRef.current.style.transform = `scaleX(${progress})`;
    }

    const shouldShow = window.scrollY > 500;
    if (shouldShow !== showBackToTopRef.current) {
      showBackToTopRef.current = shouldShow;
      setShowBackToTop(shouldShow);
    }
  }, []);

  // Handle scroll progress via rAF + ref (avoids React re-renders on scroll)
  useEffect(() => {
    let rafId = 0;

    const handleScroll = () => {
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          updateScrollUI();
        });
      }
    };

    updateScrollUI();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [updateScrollUI]);

  // Scroll to top function
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Keep active category pill scrolled into view on mobile
  useEffect(() => {
    if (window.innerWidth > 600) return;
    const activePill = filtersRef.current?.querySelector<HTMLElement>(".pp-filter-pill--active");
    activePill?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [filter]);

  // Keyboard shortcut: "/" to focus search, "Escape" to clear/blur
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "SELECT") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape" && document.activeElement === searchInputRef.current) {
        if (searchQuery) {
          setSearchQuery("");
        } else {
          searchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [searchQuery]);

  // Unlock page scroll on mount and restore home settings only on unmount
  useEffect(() => {
    document.body.style.overflow = "auto";
    document.body.style.overflowX = "clip";
    document.body.style.height = "auto";
    document.body.style.maxHeight = "none";
    document.documentElement.style.overflow = "auto";
    document.documentElement.style.overflowX = "clip";
    document.documentElement.style.height = "auto";

    window.scrollTo({ top: 0, behavior: "auto" });

    const loadTimer = window.setTimeout(() => setIsLoaded(true), 60);

    return () => {
      window.clearTimeout(loadTimer);
      document.body.style.overflow = "hidden";
      document.body.style.height = "";
      document.body.style.maxHeight = "";
      document.documentElement.style.overflow = "";
      document.documentElement.style.overflowX = "";
      document.documentElement.style.height = "";
    };
  }, []);

  // Reveal cards as they enter the viewport without blocking or delaying far-down cards
  useEffect(() => {
    updateScrollUI();
    const cards = gridRef.current?.querySelectorAll<HTMLElement>(".pc");
    if (!cards || cards.length === 0) return;

    const revealTimers: number[] = [];

    const io = new IntersectionObserver(
      (entries) => {
        let batchIndex = 0;
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const target = entry.target as HTMLElement;
            const delay = Math.min(batchIndex * 45, 180);
            batchIndex += 1;

            const timerId = window.setTimeout(() => {
              target.classList.add("pc--in");
            }, delay);
            revealTimers.push(timerId);
            io.unobserve(target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "80px 0px" }
    );

    cards.forEach((card) => {
      if (!card.classList.contains("pc--in")) {
        io.observe(card);
      }
    });

    return () => {
      io.disconnect();
      revealTimers.forEach((id) => window.clearTimeout(id));
    };
  }, [filteredProjects, updateScrollUI]);

  // 3D Tilt effect on cards — rAF-throttled & skipped on touch devices
  const handleCardMouseMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (canHoverRef.current === null) {
      canHoverRef.current = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    }
    if (!canHoverRef.current) return;

    const card = e.currentTarget;
    const clientX = e.clientX;
    const clientY = e.clientY;

    const pendingRaf = tiltRafMapRef.current.get(card);
    if (pendingRaf) {
      window.cancelAnimationFrame(pendingRaf);
    }

    const rafId = window.requestAnimationFrame(() => {
      tiltRafMapRef.current.delete(card);
      if (!card.isConnected) return;
      const rect = card.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;

      const centerX = rect.width / 2;
      const centerY = rect.height / 2;

      const rotateX = (y - centerY) / 15;
      const rotateY = (centerX - x) / 15;

      card.style.transition = "border-color 0.3s ease, box-shadow 0.3s ease";
      card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale(1.015)`;
      card.style.setProperty("--mouse-x", `${x}px`);
      card.style.setProperty("--mouse-y", `${y}px`);
      card.style.zIndex = "10";
    });

    tiltRafMapRef.current.set(card, rafId);
  };

  const handleCardMouseLeave = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const card = e.currentTarget;
    const pendingRaf = tiltRafMapRef.current.get(card);
    if (pendingRaf) {
      window.cancelAnimationFrame(pendingRaf);
      tiltRafMapRef.current.delete(card);
    }
    card.style.transition = "";
    card.style.transform = "";
    card.style.zIndex = "";
  };

  return (
    <div className={`pp ${isLoaded ? 'pp--loaded' : ''}`}>
      {/* Scroll Progress Bar */}
      <div className="pp-scroll-progress" ref={progressBarRef}></div>

      {/* Animated background */}
      <div className="pp-bg">
        <div className="pp-bg-grid"></div>
        <div className="pp-bg-glow"></div>
      </div>

      {/* Nav */}
      <nav className="pp-nav">
        <a href="/" className="pp-nav-back" data-cursor="disable">
          <MdArrowBack /> Back
        </a>
        <span className="pp-nav-logo">VS</span>
        <div className="pp-nav-stats">
          <span className="pp-nav-count">{filteredProjects.length} projects</span>
          <div className="pp-nav-filter">
            <MdFilterList />
            <select 
              value={filter} 
              onChange={(e) => setFilter(e.target.value)}
              className="pp-filter-select"
              aria-label="Filter projects by category"
            >
              {CATEGORIES.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <header className="pp-hero">
        <div className="pp-hero-content">
          <p className="pp-hero-eyebrow">Portfolio Showcase</p>
          <h1 className="pp-hero-title">
            <span className="pp-hero-title-line">Crafted with</span>
            <span className="pp-hero-title-line pp-hero-title-accent">Passion</span>
          </h1>
          <p className="pp-hero-subtitle">
            A curated collection of digital experiences, each telling a unique story through code and creativity.
          </p>
        </div>
        <div className="pp-hero-stats">
          <div className="pp-stat">
            <span className="pp-stat-number">{allProjects.length}+</span>
            <span className="pp-stat-label">Projects</span>
          </div>
          <div className="pp-stat">
            <span className="pp-stat-number">{CATEGORIES.length - 1}</span>
            <span className="pp-stat-label">Categories</span>
          </div>
          <div className="pp-stat">
            <span className="pp-stat-number">2026</span>
            <span className="pp-stat-label">Latest</span>
          </div>
        </div>
      </header>

      {/* Search & Controls */}
      <div className="pp-controls">
        <div className="pp-search">
          <MdSearch className="pp-search-icon" />
          <input
            ref={searchInputRef}
            type="text"
            placeholder="Search projects, tech stack, domain..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pp-search-input"
            aria-label="Search projects"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="pp-search-clear"
              aria-label="Clear search"
            >
              ✕
            </button>
          ) : (
            <kbd className="pp-search-kbd" aria-hidden="true">/</kbd>
          )}
        </div>
        
        <div className="pp-view-toggle">
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            className={`pp-view-btn ${viewMode === "grid" ? "pp-view-btn--active" : ""}`}
            title="Grid View"
            aria-label="Grid view"
          >
            <MdGridView />
          </button>
          <button
            type="button"
            onClick={() => setViewMode("masonry")}
            className={`pp-view-btn ${viewMode === "masonry" ? "pp-view-btn--active" : ""}`}
            title="Masonry View"
            aria-label="Masonry view"
          >
            <MdViewAgenda />
          </button>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="pp-filters" ref={filtersRef}>
        {CATEGORIES.map((cat) => (
          <button
            type="button"
            key={cat}
            onClick={() => setFilter(cat)}
            className={`pp-filter-pill ${filter === cat ? 'pp-filter-pill--active' : ''}`}
          >
            {cat}
            <span className="pp-filter-count">
              {cat === "All" ? allProjects.length : (CATEGORY_COUNTS[cat] ?? 0)}
            </span>
          </button>
        ))}
      </div>

      {/* Results count */}
      {searchQuery && (
        <div className="pp-results">
          Found <strong>{filteredProjects.length}</strong> {filteredProjects.length === 1 ? 'project' : 'projects'}
          {searchQuery && ` matching "${searchQuery}"`}
        </div>
      )}

      {/* Grid — Enhanced masonry layout */}
      <div
        className={`pp-grid pp-grid--${viewMode}${viewMode === "masonry" && filteredProjects.length >= 4 ? " pp-grid--stagger" : ""}`}
        ref={gridRef}
      >
        {filteredProjects.length > 0 ? (
          filteredProjects.map((p, i) => {
            const num = String(i + 1).padStart(2, "0");
            const toolsList = p.tools.split(", ");
            return (
              <a
                key={p.link}
                href={p.link}
                target="_blank"
                rel="noopener noreferrer"
                className={`pc${p.featured ? " pc--featured" : ""}`}
                data-cursor="disable"
                onMouseMove={handleCardMouseMove}
                onMouseLeave={handleCardMouseLeave}
              >
                {/* Card header */}
                <div className="pc-header">
                  <div className="pc-meta">
                    <span className="pc-cat">{p.category}</span>
                    {p.featured && <span className="pc-featured-tag">Featured</span>}
                    {p.year && <span className="pc-year">{p.year}</span>}
                  </div>
                  <div className="pc-arrow">
                    <MdArrowOutward />
                  </div>
                </div>

                {/* Screenshot with overlay */}
                <div className="pc-img-wrap">
                  <div className="pc-badge">{num}</div>
                  <div className="pc-img-overlay">
                    <div className="pc-img-overlay-content">
                      <span>View Project</span>
                      <MdArrowOutward />
                    </div>
                  </div>
                  <img
                    src={p.image}
                    alt={p.title}
                    loading={i < 3 ? "eager" : "lazy"}
                    decoding="async"
                  />
                </div>

                {/* Card content */}
                <div className="pc-content">
                  <div className="pc-title-wrap">
                    <h2 className="pc-title">{p.title}</h2>
                    {p.type && <span className="pc-type">{p.type}</span>}
                  </div>
                  <p className="pc-desc">{p.description}</p>
                  
                  {/* Tech stack with enhanced styling */}
                  <div className="pc-tech">
                    <span className="pc-tech-label">Built with</span>
                    <div className="pc-pills">
                      {toolsList.slice(0, 4).map((t, idx) => (
                        <span key={`${t}-${idx}`} className="pc-pill" style={{'--delay': `${idx * 0.1}s`} as React.CSSProperties}>
                          {t}
                        </span>
                      ))}
                      {toolsList.length > 4 && (
                        <span className="pc-pill pc-pill--more">
                          +{toolsList.length - 4}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Hover glow effect */}
                <div className="pc-glow"></div>
              </a>
            );
          })
        ) : (
          <div className="pp-empty">
            <div className="pp-empty-icon">
              <MdSearchOff />
            </div>
            <h3 className="pp-empty-title">No projects found</h3>
            <p className="pp-empty-text">
              Try adjusting your search or filter to find what you're looking for.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setFilter("All");
              }}
              className="pp-empty-btn"
            >
              Clear all filters
            </button>
          </div>
        )}
      </div>

      {/* Back to Top Button */}
      <button
        type="button"
        onClick={scrollToTop}
        className={`pp-back-to-top ${showBackToTop ? 'pp-back-to-top--visible' : ''}`}
        aria-label="Back to top"
      >
        <MdKeyboardArrowUp />
      </button>

      {/* Enhanced footer */}
      <footer className="pp-footer">
        <div className="pp-footer-content">
          <div className="pp-footer-left">
            <a href="/" className="pp-footer-back" data-cursor="disable">
              <MdArrowBack /> Back to home
            </a>
            <p className="pp-footer-text">
              Designed &amp; Built by Vishesh Sanghvi
            </p>
          </div>
          <div className="pp-footer-right">
            <p className="pp-footer-copyright">© {new Date().getFullYear()} All rights reserved</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Projects;
