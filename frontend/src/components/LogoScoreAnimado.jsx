import logo from "../assets/Logo.png";

const arcoScore = "M 24 69 C 16 58 16 45 21 36 C 27 26 39 26 50 26 C 61 26 73 26 79 36 C 84 45 84 58 76 69";

export default function LogoScoreAnimado({ alt = "Equity Line", className = "" }) {
  return (
    <span className={["logo-score", className].filter(Boolean).join(" ")}>
      <img src={logo} alt={alt} className="logo-score__image" />
      <svg
        className="logo-score__overlay"
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
        focusable="false"
      >
        <path className="logo-score__glow" d={arcoScore} pathLength="100" />
        <path className="logo-score__glint" d={arcoScore} pathLength="100" />
      </svg>
    </span>
  );
}
