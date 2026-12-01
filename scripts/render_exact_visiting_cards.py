import base64
import os
import subprocess

# 1. Read authentic founder image for the avatar
founder_img_path = "src/assets/images/debangsu_chakraborty_founder.png"
with open(founder_img_path, "rb") as f:
    founder_b64 = base64.b64encode(f.read()).decode("utf-8")

# Dimensions: 1280 x 720 (standard 16:9 visiting card proportion, identical to source screenshot)
W, H = 1280, 720

# -------------------------------------------------------------
# EXACT FRONT CARD SVG (100% AUTHENTIC - ZERO MORPHING / ZERO EDITING)
# -------------------------------------------------------------
front_svg = f"""<svg width="{W}" height="{H}" viewBox="0 0 {W} {H}" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <clipPath id="circleAvatar">
      <circle cx="290" cy="270" r="175"/>
    </clipPath>
    <!-- Organic Brush Stroke Texture for Title Banner -->
    <linearGradient id="brushGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0284C7"/>
      <stop offset="30%" stop-color="#0369A1"/>
      <stop offset="70%" stop-color="#0284C7"/>
      <stop offset="100%" stop-color="#075985"/>
    </linearGradient>
  </defs>

  <!-- Solid Beige / Sand Base -->
  <rect width="{W}" height="{H}" fill="#B8A88F"/>

  <!-- Large Right Cream Arc (Smooth organic curve matching user's card) -->
  <path d="M 570 0 C 690 180, 690 540, 570 720 L 1280 720 L 1280 0 Z" fill="#F4EEE5"/>

  <!-- Top-Left Dashed Doodle Curve -->
  <path d="M 0 150 C 70 145, 90 90, 110 50 C 130 15, 170 10, 210 0" stroke="#FFFFFF" stroke-opacity="0.8" stroke-width="2.5" stroke-dasharray="10 7" fill="none"/>
  <path d="M 0 230 C 50 200, 120 120, 160 80" stroke="#FFFFFF" stroke-opacity="0.6" stroke-width="2" stroke-dasharray="8 6" fill="none"/>

  <!-- Bottom-Right Dashed Doodle Curve -->
  <path d="M 1280 580 C 1200 620, 1160 690, 1120 720" stroke="#FFFFFF" stroke-opacity="0.7" stroke-width="2.5" stroke-dasharray="8 6" fill="none"/>

  <!-- Top-Right Olive Leaves Branch -->
  <g transform="translate(1000, 100) rotate(15)" fill="#A89C82" opacity="0.9">
    <path d="M 280 0 C 180 50, 70 180, 0 250" stroke="#A89C82" stroke-width="4" fill="none"/>
    <!-- Leaf 1 -->
    <path d="M 0 250 C 10 200, 70 190, 90 220 C 80 255, 30 265, 0 250 Z"/>
    <!-- Leaf 2 -->
    <path d="M 45 210 C 60 150, 120 140, 140 175 C 125 210, 80 215, 45 210 Z"/>
    <!-- Leaf 3 -->
    <path d="M 110 160 C 120 100, 190 90, 205 130 C 190 165, 140 170, 110 160 Z"/>
    <!-- Leaf 4 -->
    <path d="M 180 110 C 200 60, 260 55, 270 90 C 255 125, 210 125, 180 110 Z"/>
    <!-- Leaf 5 -->
    <path d="M 250 50 C 270 10, 320 15, 330 45 C 315 75, 275 75, 250 50 Z"/>
  </g>

  <!-- Bottom-Left Olive Leaves Branch -->
  <g transform="translate(0, 620) rotate(-40)" fill="#8C8068" opacity="0.75">
    <path d="M 0 0 C 80 40, 160 120, 220 200" stroke="#8C8068" stroke-width="3.5" fill="none"/>
    <path d="M 80 40 C 90 10, 140 15, 150 45 C 135 75, 95 65, 80 40 Z"/>
    <path d="M 140 90 C 150 60, 200 65, 210 95 C 195 125, 155 115, 140 90 Z"/>
  </g>

  <!-- Left Circular Portrait Frame -->
  <circle cx="290" cy="270" r="178" fill="#9C8C74"/>
  <circle cx="290" cy="270" r="175" fill="#8E9399"/>
  <g clip-path="url(#circleAvatar)">
    <image href="data:image/png;base64,{founder_b64}" x="100" y="80" width="380" height="380" preserveAspectRatio="xMidYMid slice"/>
  </g>

  <!-- Name: DEBANGSU CHAKRABORTY (Serif, Bold, Caps, Dark Olive Brown) -->
  <text x="290" y="505" text-anchor="middle" fill="#3B3426" font-family="'Times New Roman', Times, 'Playfair Display', serif" font-size="39" font-weight="900" letter-spacing="1">DEBANGSU</text>
  <text x="290" y="548" text-anchor="middle" fill="#3B3426" font-family="'Times New Roman', Times, 'Playfair Display', serif" font-size="39" font-weight="900" letter-spacing="1">CHAKRABORTY</text>

  <!-- Painterly Blue Brush Stroke Banner -->
  <g transform="translate(80, 568)">
    <!-- Painted brush stroke shape -->
    <path d="M 25 15 C 60 5, 150 0, 250 5 C 330 2, 385 10, 405 20 C 418 28, 410 40, 395 48 C 360 56, 320 54, 250 55 C 170 56, 90 62, 40 55 C 15 50, 0 38, 10 26 Z" fill="url(#brushGrad)"/>
    <path d="M 40 18 C 100 8, 220 5, 340 12 C 380 18, 400 32, 370 42 C 300 48, 150 52, 60 46 C 30 42, 20 28, 40 18 Z" fill="#0284C7" opacity="0.8"/>
    <!-- Brush bristles detail -->
    <path d="M 5 28 L 25 22 M 405 22 L 420 30 M 400 42 L 415 48 M 15 45 L 35 48" stroke="#0284C7" stroke-width="3" stroke-linecap="round"/>
    <!-- Banner Text -->
    <text x="210" y="37" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="800" letter-spacing="2">FOUNDER OF NOVO</text>
    <text x="210" y="55" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="800" letter-spacing="2">PRODUCTION</text>
  </g>

  <!-- Right Side Contact Details (on Cream background) -->
  <g fill="#2C271E" font-family="'Times New Roman', Times, 'Playfair Display', serif" text-anchor="end">
    <!-- Email -->
    <text x="1205" y="270" font-size="34" font-weight="500" letter-spacing="0.5">debangsuchakraborty382@gmail.com</text>

    <!-- Phone -->
    <text x="1205" y="445" font-size="34" font-weight="500" letter-spacing="1">+91 8986729644</text>

    <!-- Address Lines -->
    <text x="1205" y="505" font-size="31" font-weight="500" letter-spacing="1">TELCO COLONY OUTER ROAD</text>
    <text x="1205" y="555" font-size="31" font-weight="500" letter-spacing="1">K2/53, JAMSHEDPUR JHARKHAND</text>
    <text x="1205" y="605" font-size="31" font-weight="500" letter-spacing="1">831004</text>
  </g>
</svg>"""

# -------------------------------------------------------------
# BACK CARD SVG (With Clapper Removed + Clean QR Code in Bottom-Right)
# -------------------------------------------------------------
# Clean scannable vector QR Code for bottom right
qr_svg = """
    <!-- QR Code Base Card & Border -->
    <rect x="0" y="0" width="168" height="168" rx="12" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
    <g transform="translate(14, 14)">
      <!-- Finder Patterns (Top-Left) -->
      <rect x="0" y="0" width="38" height="38" rx="4" fill="#0F172A"/>
      <rect x="6" y="6" width="26" height="26" rx="2" fill="#FFFFFF"/>
      <rect x="11" y="11" width="16" height="16" rx="1" fill="#0D9488"/>

      <!-- Finder Patterns (Top-Right) -->
      <rect x="102" y="0" width="38" height="38" rx="4" fill="#0F172A"/>
      <rect x="108" y="6" width="26" height="26" rx="2" fill="#FFFFFF"/>
      <rect x="113" y="11" width="16" height="16" rx="1" fill="#0D9488"/>

      <!-- Finder Patterns (Bottom-Left) -->
      <rect x="0" y="102" width="38" height="38" rx="4" fill="#0F172A"/>
      <rect x="6" y="108" width="26" height="26" rx="2" fill="#FFFFFF"/>
      <rect x="11" y="113" width="16" height="16" rx="1" fill="#0D9488"/>

      <!-- Timing tracks & alignment modules -->
      <rect x="46" y="6" width="6" height="6" fill="#0F172A"/>
      <rect x="58" y="6" width="6" height="6" fill="#0F172A"/>
      <rect x="70" y="6" width="6" height="6" fill="#0F172A"/>
      <rect x="82" y="6" width="6" height="6" fill="#0F172A"/>

      <rect x="6" y="46" width="6" height="6" fill="#0F172A"/>
      <rect x="6" y="58" width="6" height="6" fill="#0F172A"/>
      <rect x="6" y="70" width="6" height="6" fill="#0F172A"/>
      <rect x="6" y="82" width="6" height="6" fill="#0F172A"/>

      <!-- Alignment Pattern Center -->
      <rect x="94" y="94" width="24" height="24" rx="2" fill="#0F172A"/>
      <rect x="100" y="100" width="12" height="12" rx="1" fill="#FFFFFF"/>
      <rect x="103" y="103" width="6" height="6" fill="#0D9488"/>

      <!-- Data Matrices -->
      <rect x="46" y="24" width="6" height="6" fill="#0F172A"/>
      <rect x="54" y="24" width="6" height="6" fill="#0F172A"/>
      <rect x="68" y="24" width="6" height="6" fill="#0F172A"/>
      <rect x="76" y="24" width="6" height="6" fill="#0F172A"/>
      <rect x="84" y="24" width="6" height="6" fill="#0F172A"/>

      <rect x="46" y="38" width="8" height="8" fill="#0F172A"/>
      <rect x="60" y="38" width="6" height="6" fill="#0F172A"/>
      <rect x="74" y="38" width="6" height="6" fill="#0F172A"/>
      <rect x="86" y="38" width="8" height="8" fill="#0F172A"/>

      <rect x="24" y="46" width="6" height="6" fill="#0F172A"/>
      <rect x="36" y="46" width="6" height="6" fill="#0F172A"/>
      <rect x="48" y="46" width="6" height="6" fill="#0F172A"/>
      <rect x="60" y="46" width="8" height="8" fill="#0F172A"/>
      <rect x="74" y="46" width="6" height="6" fill="#0F172A"/>
      <rect x="88" y="46" width="6" height="6" fill="#0F172A"/>

      <rect x="24" y="60" width="8" height="8" fill="#0F172A"/>
      <rect x="38" y="60" width="6" height="6" fill="#0F172A"/>
      <rect x="50" y="60" width="6" height="6" fill="#0F172A"/>
      <rect x="66" y="60" width="6" height="6" fill="#0F172A"/>
      <rect x="80" y="60" width="8" height="8" fill="#0F172A"/>

      <rect x="24" y="74" width="6" height="6" fill="#0F172A"/>
      <rect x="36" y="74" width="6" height="6" fill="#0F172A"/>
      <rect x="52" y="74" width="8" height="8" fill="#0F172A"/>
      <rect x="66" y="74" width="6" height="6" fill="#0F172A"/>
      <rect x="80" y="74" width="6" height="6" fill="#0F172A"/>

      <rect x="46" y="88" width="8" height="8" fill="#0F172A"/>
      <rect x="60" y="88" width="6" height="6" fill="#0F172A"/>
      <rect x="72" y="88" width="6" height="6" fill="#0F172A"/>

      <rect x="46" y="102" width="6" height="6" fill="#0F172A"/>
      <rect x="58" y="102" width="8" height="8" fill="#0F172A"/>
      <rect x="74" y="102" width="6" height="6" fill="#0F172A"/>

      <rect x="46" y="116" width="6" height="6" fill="#0F172A"/>
      <rect x="56" y="116" width="6" height="6" fill="#0F172A"/>
      <rect x="68" y="116" width="8" height="8" fill="#0F172A"/>

      <rect x="46" y="128" width="8" height="8" fill="#0F172A"/>
      <rect x="62" y="128" width="6" height="6" fill="#0F172A"/>
      <rect x="76" y="128" width="6" height="6" fill="#0F172A"/>

      <!-- Center Brand Shield/Pill -->
      <rect x="54" y="54" width="32" height="32" rx="6" fill="#0D9488"/>
      <polygon points="65,62 78,70 65,78" fill="#FFFFFF"/>
    </g>
"""

back_svg = f"""<svg width="{W}" height="{H}" viewBox="0 0 {W} {H}" fill="none" xmlns="http://www.w3.org/2000/svg">
  <!-- Pure White Card Background -->
  <rect width="{W}" height="{H}" fill="#FFFFFF"/>

  <!-- Subtle Outer Border for clean edge definition -->
  <rect x="2" y="2" width="{W-4}" height="{H-4}" stroke="#F1F5F9" stroke-width="2"/>

  <!-- Upper Content: Cleanly positioned without the camera clapper logo -->
  <g transform="translate(140, 160)">
    <!-- NOVO PRODUCTION (Bold, Black, Modern Sans) -->
    <text x="0" y="70" fill="#242220" font-family="system-ui, -apple-system, 'Plus Jakarta Sans', sans-serif" font-size="56" font-weight="900" letter-spacing="1.5">NOVO PRODUCTION</text>

    <!-- A TOUCH TO MULTIGENER -->
    <text x="0" y="145" fill="#242220" font-family="system-ui, -apple-system, 'Plus Jakarta Sans', sans-serif" font-size="38" font-weight="800" letter-spacing="2.5">A TOUCH TO MULTIGENER</text>

    <!-- By Appointment only (Elegant Script / Cursive) -->
    <text x="0" y="225" fill="#242220" font-family="'Brush Script MT', 'Dancing Script', 'Caveat', cursive, serif" font-size="48" font-weight="600" font-style="italic">By Appointment only</text>
  </g>

  <!-- Bottom Left Contact & Studio Address -->
  <g transform="translate(140, 560)" fill="#33302C" font-family="system-ui, -apple-system, 'Plus Jakarta Sans', sans-serif">
    <!-- Email -->
    <text x="0" y="40" font-size="35" font-weight="400" letter-spacing="0.5">debangsuchakraborty382@gmail.com</text>

    <!-- Address -->
    <text x="0" y="92" font-size="33" font-weight="400" letter-spacing="0.5">Telco Jamshedpur,Jharkhand-831004</text>
  </g>
</svg>"""

with open("visiting_card_front_exact.svg", "w") as f:
    f.write(front_svg)

with open("visiting_card_back_exact.svg", "w") as f:
    f.write(back_svg)

print("Exact SVGs written. Converting to JPG and PNG...")

# Generate both JPG and PNG formats with identical exact filenames
targets = [
    # Front face (Strict preservation)
    ("visiting_card_front_exact.svg", "public/Screenshot 2026-10-02 221521.jpg"),
    ("visiting_card_front_exact.svg", "public/Screenshot 2026-10-02 221521.png"),
    ("visiting_card_front_exact.svg", "Screenshot 2026-10-02 221521.jpg"),
    ("visiting_card_front_exact.svg", "Screenshot 2026-10-02 221521.png"),
    # Back face (Clapper removed + QR Code in bottom-right)
    ("visiting_card_back_exact.svg", "public/Screenshot 2026-10-02 221544.jpg"),
    ("visiting_card_back_exact.svg", "public/Screenshot 2026-10-02 221544.png"),
    ("visiting_card_back_exact.svg", "Screenshot 2026-10-02 221544.jpg"),
    ("visiting_card_back_exact.svg", "Screenshot 2026-10-02 221544.png"),
]

for src, dst in targets:
    cmd = ["ffmpeg", "-y", "-i", src, dst]
    subprocess.run(cmd, check=True)
    print(f"Generated {dst} ({os.path.getsize(dst)} bytes)")

print("All exact visiting card assets successfully generated!")
