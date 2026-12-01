import base64
import os
import subprocess

# Read authentic founder portrait
founder_img_path = "src/assets/images/debangsu_chakraborty_founder.png"
with open(founder_img_path, "rb") as f:
    founder_b64 = base64.b64encode(f.read()).decode("utf-8")

# Read brand logo
with open("public/brand-logo.svg", "r") as f:
    brand_logo_svg = f.read()

# Dimensions for 1.75 / 1 aspect ratio visiting card (1050 x 600)
W, H = 1050, 600

# 1. FRONT FACE SVG: Debangsu Chakraborty Profile, Photo, Contact Details
front_svg = f"""<svg width="{W}" height="{H}" viewBox="0 0 {W} {H}" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="frontBg" x1="0" y1="0" x2="{W}" y2="{H}" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#090E17"/>
      <stop offset="50%" stop-color="#0E1A29"/>
      <stop offset="100%" stop-color="#07121E"/>
    </linearGradient>
    <linearGradient id="accentTeal" x1="0" y1="0" x2="300" y2="300" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#2DD4BF"/>
      <stop offset="100%" stop-color="#0D9488"/>
    </linearGradient>
    <linearGradient id="goldAccent" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FCD34D"/>
      <stop offset="100%" stop-color="#F59E0B"/>
    </linearGradient>
    <clipPath id="portraitClip">
      <circle cx="190" cy="300" r="140"/>
    </clipPath>
    <filter id="cardGlow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="8" stdDeviation="16" flood-color="#0D9488" flood-opacity="0.25"/>
    </filter>
  </defs>

  <!-- Background Base -->
  <rect width="{W}" height="{H}" rx="24" fill="url(#frontBg)"/>
  
  <!-- Outer Border Frame -->
  <rect x="2" y="2" width="{W-4}" height="{H-4}" rx="22" stroke="#1E293B" stroke-width="2"/>
  <rect x="18" y="18" width="{W-36}" height="{H-36}" rx="16" stroke="#0D9488" stroke-opacity="0.3" stroke-width="1.5" stroke-dasharray="8 6"/>

  <!-- Subtle Film Slate Motifs on Corner -->
  <path d="M 0 0 L 140 0 L 0 140 Z" fill="#0D9488" fill-opacity="0.08"/>
  <path d="M {W} {H} L {W-140} {H} L {W} {H-140} Z" fill="#2DD4BF" fill-opacity="0.08"/>

  <!-- Left: Authentic Founder Portrait Frame -->
  <g filter="url(#cardGlow)">
    <circle cx="190" cy="300" r="148" fill="url(#accentTeal)"/>
    <circle cx="190" cy="300" r="144" fill="#090E17"/>
    <g clip-path="url(#portraitClip)">
      <image href="data:image/png;base64,{founder_b64}" x="40" y="145" width="300" height="300" preserveAspectRatio="xMidYMid slice"/>
    </g>
    <circle cx="190" cy="300" r="140" stroke="#5EEAD4" stroke-width="3" fill="none"/>
  </g>

  <!-- Status / Certified Pill -->
  <g transform="translate(110, 470)">
    <rect width="160" height="32" rx="16" fill="#0D9488" fill-opacity="0.25" stroke="#2DD4BF" stroke-width="1.5"/>
    <circle cx="22" cy="16" r="5" fill="#4ADE80"/>
    <text x="36" y="21" fill="#E2E8F0" font-family="system-ui, sans-serif" font-size="12" font-weight="700" letter-spacing="1.5">OFFICIAL FOUNDER</text>
  </g>

  <!-- Right: Identity, Name & Contact Details -->
  <g transform="translate(390, 110)">
    
    <!-- Studio Header Pill -->
    <rect x="0" y="0" width="180" height="26" rx="6" fill="#14B8A6" fill-opacity="0.15" stroke="#14B8A6" stroke-opacity="0.4" stroke-width="1"/>
    <text x="12" y="18" fill="#2DD4BF" font-family="system-ui, sans-serif" font-size="11" font-weight="800" letter-spacing="2">NOVO PRODUCTION</text>

    <!-- Founder Name -->
    <text x="0" y="75" fill="#FFFFFF" font-family="'Fraunces', Georgia, serif" font-size="44" font-weight="700" letter-spacing="-0.5">Debangsu Chakraborty</text>

    <!-- Official Title -->
    <text x="0" y="112" fill="#F59E0B" font-family="system-ui, sans-serif" font-size="18" font-weight="700" letter-spacing="2.5">FOUNDER &amp; MULTIMEDIA SPECIALIST</text>

    <!-- Divider Line -->
    <line x1="0" y1="135" x2="580" y2="135" stroke="#334155" stroke-width="1.5"/>
    <line x1="0" y1="135" x2="160" y2="135" stroke="#0D9488" stroke-width="2.5"/>

    <!-- Core Skills Badges -->
    <g transform="translate(0, 155)">
      <rect x="0" y="0" width="130" height="28" rx="6" fill="#1E293B" stroke="#334155" stroke-width="1"/>
      <text x="65" y="18" text-anchor="middle" fill="#E2E8F0" font-family="system-ui, sans-serif" font-size="11" font-weight="600">Video Editing</text>

      <rect x="140" y="0" width="130" height="28" rx="6" fill="#1E293B" stroke="#334155" stroke-width="1"/>
      <text x="205" y="18" text-anchor="middle" fill="#E2E8F0" font-family="system-ui, sans-serif" font-size="11" font-weight="600">3D Blender Art</text>

      <rect x="280" y="0" width="130" height="28" rx="6" fill="#1E293B" stroke="#334155" stroke-width="1"/>
      <text x="345" y="18" text-anchor="middle" fill="#E2E8F0" font-family="system-ui, sans-serif" font-size="11" font-weight="600">Photo Retouching</text>

      <rect x="420" y="0" width="150" height="28" rx="6" fill="#1E293B" stroke="#334155" stroke-width="1"/>
      <text x="495" y="18" text-anchor="middle" fill="#E2E8F0" font-family="system-ui, sans-serif" font-size="11" font-weight="600">YouTube Growth</text>
    </g>

    <!-- Contact & Proof Info -->
    <g transform="translate(0, 220)">
      <!-- Email -->
      <g transform="translate(0, 0)">
        <circle cx="16" cy="14" r="14" fill="#0D9488" fill-opacity="0.2"/>
        <text x="16" y="19" text-anchor="middle" fill="#2DD4BF" font-family="system-ui, sans-serif" font-size="13">✉</text>
        <text x="42" y="11" fill="#94A3B8" font-family="system-ui, sans-serif" font-size="11" font-weight="600" letter-spacing="1">DIRECT INQUIRIES</text>
        <text x="42" y="27" fill="#F8FAFC" font-family="monospace" font-size="14" font-weight="600">debangsukumar9382@gmail.com</text>
      </g>

      <!-- Channel Scale Proof -->
      <g transform="translate(320, 0)">
        <circle cx="16" cy="14" r="14" fill="#F59E0B" fill-opacity="0.2"/>
        <text x="16" y="19" text-anchor="middle" fill="#F59E0B" font-family="system-ui, sans-serif" font-size="13">★</text>
        <text x="42" y="11" fill="#94A3B8" font-family="system-ui, sans-serif" font-size="11" font-weight="600" letter-spacing="1">CHANNEL SCALE</text>
        <text x="42" y="27" fill="#FCD34D" font-family="system-ui, sans-serif" font-size="15" font-weight="700">1M – 2M+ Audience Growth</text>
      </g>
    </g>

    <!-- Bottom Verification Line -->
    <g transform="translate(0, 310)">
      <text x="0" y="0" fill="#64748B" font-family="system-ui, sans-serif" font-size="11" letter-spacing="1">NOVO PRODUCTION STUDIO · CREATIVE DIRECTION &amp; POST-PRODUCTION</text>
    </g>

  </g>
</svg>"""

# 2. BACK FACE SVG: Novo Production Logo, "A TOUCH TO MULTIGENER", Appointment Info
back_svg = f"""<svg width="{W}" height="{H}" viewBox="0 0 {W} {H}" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="backBg" x1="0" y1="0" x2="{W}" y2="{H}" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#050911"/>
      <stop offset="50%" stop-color="#0A1624"/>
      <stop offset="100%" stop-color="#040B14"/>
    </linearGradient>
    <radialGradient id="centerGlow" cx="50%" cy="45%" r="40%">
      <stop offset="0%" stop-color="#0D9488" stop-opacity="0.2"/>
      <stop offset="100%" stop-color="#0A1624" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <!-- Background Base -->
  <rect width="{W}" height="{H}" rx="24" fill="url(#backBg)"/>
  <rect width="{W}" height="{H}" fill="url(#centerGlow)"/>
  
  <!-- Outer Border Frame -->
  <rect x="2" y="2" width="{W-4}" height="{H-4}" rx="22" stroke="#1E293B" stroke-width="2"/>
  <rect x="18" y="18" width="{W-36}" height="{H-36}" rx="16" stroke="#2DD4BF" stroke-opacity="0.3" stroke-width="1.5" stroke-dasharray="8 6"/>

  <!-- Diagonal Slate Stripes Motif -->
  <g opacity="0.04" stroke="#FFFFFF" stroke-width="2">
    <line x1="0" y1="100" x2="300" y2="0"/>
    <line x1="0" y1="200" x2="600" y2="0"/>
    <line x1="0" y1="300" x2="900" y2="0"/>
    <line x1="150" y1="{H}" x2="{W}" y2="100"/>
    <line x1="450" y1="{H}" x2="{W}" y2="300"/>
  </g>

  <!-- Center Logo & Branding -->
  <g transform="translate({W/2 - 120}, 70) scale(0.6)">
    {brand_logo_svg.split("<svg", 1)[1].split(">", 1)[1].rsplit("</svg>", 1)[0]}
  </g>

  <!-- Main Motto / Slogan: "A TOUCH TO MULTIGENER" -->
  <text x="{W/2}" y="365" text-anchor="middle" fill="#FFFFFF" font-family="'Fraunces', Georgia, serif" font-size="28" font-weight="700" letter-spacing="4">"A TOUCH TO MULTIGENER"</text>
  
  <text x="{W/2}" y="395" text-anchor="middle" fill="#14B8A6" font-family="system-ui, sans-serif" font-size="13" font-weight="700" letter-spacing="3">MULTIMEDIA CREATIVE DIRECTION &amp; POST-PRODUCTION</text>

  <!-- Divider Line -->
  <line x1="{W/2 - 200}" y1="420" x2="{W/2 + 200}" y2="420" stroke="#334155" stroke-width="1.5"/>
  <circle cx="{W/2}" cy="420" r="4" fill="#F59E0B"/>

  <!-- Appointment Info & Studio Details -->
  <g transform="translate(0, 455)">
    <!-- Appointment Info Pill -->
    <rect x="{W/2 - 210}" y="0" width="420" height="42" rx="21" fill="#0F172A" stroke="#0D9488" stroke-width="1.5"/>
    <circle cx="{W/2 - 180}" cy="21" r="6" fill="#2DD4BF"/>
    <text x="{W/2}" y="26" text-anchor="middle" fill="#F8FAFC" font-family="system-ui, sans-serif" font-size="13" font-weight="600" letter-spacing="1">
      APPOINTMENT INFO: BY DIRECT CREATOR CONSULTATION
    </text>
  </g>

  <!-- Bottom Details -->
  <text x="{W/2}" y="540" text-anchor="middle" fill="#64748B" font-family="system-ui, sans-serif" font-size="11" letter-spacing="2">
    FOUNDED BY DEBANGSU CHAKRABORTY · HIGH-IMPACT DIGITAL EXPERIENCES
  </text>
</svg>"""

with open("temp_front.svg", "w") as f:
    f.write(front_svg)

with open("temp_back.svg", "w") as f:
    f.write(back_svg)

print("SVG files generated. Converting to JPG via ImageMagick...")

# Convert to high-resolution JPGs
targets = [
    ("temp_front.svg", "public/Screenshot 2026-10-02 221521.jpg"),
    ("temp_front.svg", "Screenshot 2026-10-02 221521.jpg"),
    ("temp_back.svg", "public/Screenshot 2026-10-02 221544.jpg"),
    ("temp_back.svg", "Screenshot 2026-10-02 221544.jpg")
]

for src, dst in targets:
    cmd = ["convert", "-density", "150", src, "-quality", "95", dst]
    subprocess.run(cmd, check=True)
    print(f"Generated {dst} ({os.path.getsize(dst)} bytes)")

# Cleanup temporary SVGs
os.remove("temp_front.svg")
os.remove("temp_back.svg")
print("Card generation complete!")
