import { PropsWithChildren, useEffect, useState } from "react";
import "./styles/Landing.css";

const Landing = ({ children }: PropsWithChildren) => {
  const [hasScrolled, setHasScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setHasScrolled(window.scrollY > 40);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <div className="landing-section" id="landingDiv">
        <div className="landing-container">
          <div className="landing-intro">
            <h2>Hello! I'm</h2>
            <h1>
              VISHESH
              <br />
              <span>SANGHVI</span>
            </h1>
          </div>
          <div className="landing-info">
            <h3>Software Development Engineer</h3>
            <h2 className="landing-info-h2">
              <div className="landing-h2-1">Developer</div>
              <div className="landing-h2-2">Designer</div>
            </h2>
            <h2>
              <div className="landing-h2-info">Designer</div>
              <div className="landing-h2-info-1">Developer</div>
            </h2>
          </div>
          <div
            className={`landing-scroll-cue ${hasScrolled ? "landing-scroll-cue--hidden" : ""}`}
            aria-hidden="true"
          >
            <span className="landing-scroll-line" />
          </div>
        </div>
        {children}
      </div>
    </>
  );
};

export default Landing;
