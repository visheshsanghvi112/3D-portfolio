import "./styles/About.css";

const About = () => {
  return (
    <div className="about-section" id="about">
      <div className="about-me">
        <h3 className="title">About Me</h3>
        <p className="para">
          I&apos;m <span className="about-highlight">Vishesh Sunil Sanghvi,</span> a
          software engineer with 2+ years of experience building scalable backend
          systems and end-to-end software products. I specialize in{" "}
          <span className="about-highlight">Python, FastAPI, and microservices,</span>{" "}
          with hands-on experience designing cloud-native applications on{" "}
          <span className="about-highlight">Azure and GCP,</span> shipping
          CI/CD-driven releases with Docker, and integrating AI workflows using{" "}
          <span className="about-highlight">LLMs.</span> I enjoy translating
          business goals into secure, reliable, and high-performance systems that
          are easy to maintain.
        </p>
      </div>
    </div>
  );
};

export default About;
