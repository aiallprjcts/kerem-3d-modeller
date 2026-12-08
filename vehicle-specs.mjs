// Araçların gerçek fabrika verileri ve oyun içi yerel referans noktaları.
// Koordinat sistemi (tüm oyunla aynı): ileri +Z, yukarı +Y, araç solu +X.
// Yerel konumlar model normalize edildikten sonraki hâle göredir
// (vehicle-catalog.mjs: x/z merkezlenir, tekerler y=0 zeminine oturur).
//
// `cameraEye` doğrudan vehicle-catalog.mjs içindeki `camera.cockpit`
// değerlerinden alınmıştır. Katalogdaki sıra [ileri, yükseklik, yan] iken
// burada [yan(x), yükseklik(y), ileri(z)] olarak yazılır; böylece kokpit
// kamerası, koltuk ve far konumları katalogla birebir hizalı kalır.
// Örnek: r34 kamera [0.16, 1.07, -0.34] -> cameraEye [-0.34, 1.07, 0.16]
// (yan -0.34 = sağ taraf, yani RHD).

export const DASH_THEMES = ['jdm-amber', 'modern-digital', 'classic-analog', 'commercial-green', 'fighter-hud'];

export const VEHICLE_SPECS = {
  // Nissan Skyline GT-R R34 (1999–2002)
  // RB26DETT 2.6 L sıralı 6, 280 PS, 392 Nm @ 3200–4800 d/d, ATTESA E-TS Pro AWD.
  // Getrag V160 6 ileri manuel, 3.545 son dişli. Boş ağırlık 1560 kg.
  r34: {
    id: 'r34',
    name: 'Nissan Skyline GT-R R34',
    massKg: 1560,
    driveType: 'AWD',
    wheelbase: 2.665,
    trackWidth: 1.485,
    cgHeight: 0.50,
    gearRatios: [3.827, 2.360, 1.685, 1.312, 1.000, 0.793],
    reverseGearRatio: 3.280,
    finalDrive: 3.545,
    idleRpm: 850,
    redlineRpm: 8000,
    torqueCurve: [
      [850, 170], [1500, 290], [2200, 352], [3200, 392], [4000, 392],
      [4800, 392], [5600, 372], [6800, 332], [7600, 290], [8000, 250],
    ],
    turboBoostBar: 0.95,
    springRate: 42000,
    damping: 3500,
    tireGrip: 1.15,
    cylinders: 6,
    wheelRadius: 0.31,
    topSpeedKmh: 250,
    lights: {
      frontLeft: [0.62, 0.62, 2.18],
      frontRight: [-0.62, 0.62, 2.18],
      rearLeft: [0.64, 0.76, -2.20],
      rearRight: [-0.64, 0.76, -2.20],
    },
    driverSeat: [-0.34, 0.44, 0.11],
    cameraEye: [-0.34, 1.07, 0.16],
    doorEntryLeft: [1.08, 0.02, 0.18],
    doorEntryRight: [-1.08, 0.02, 0.18],
    steeringWheelHandOffset: 0.185,
    dashTheme: 'jdm-amber',
    doorOpenAngle: 1.05,
  },

  // Mitsubishi RVR / ASX 1.6 MIVEC (oyun kataloğundaki 2026 RVR gövdesi)
  // 4A92 1.6 L, 117 PS, 154 Nm @ 4000 d/d, önden çekiş, 5 ileri manuel.
  // (Fabrikada 2026 Kanada RVR'si 2.0 + CVT'dir; oyun 5/6 ileri kuralı için
  // Türkiye'de satılan ASX/RVR 1.6 MIVEC 5MT aktarma organı kullanılır.)
  rvr: {
    id: 'rvr',
    name: 'Mitsubishi RVR 2026',
    massKg: 1290,
    driveType: 'FWD',
    wheelbase: 2.670,
    trackWidth: 1.525,
    cgHeight: 0.64,
    gearRatios: [3.583, 1.947, 1.343, 1.024, 0.820],
    reverseGearRatio: 3.363,
    finalDrive: 4.235,
    idleRpm: 750,
    redlineRpm: 6500,
    torqueCurve: [
      [750, 108], [1500, 140], [2500, 150], [3500, 154], [4000, 154],
      [4800, 148], [5600, 133], [6200, 118], [6500, 108],
    ],
    turboBoostBar: 0,
    springRate: 33000,
    damping: 2800,
    tireGrip: 1.00,
    cylinders: 4,
    wheelRadius: 0.35,
    topSpeedKmh: 190,
    hasNativeTurnSignals: true,
    lights: {
      frontLeft: [0.66, 0.78, 2.10],
      frontRight: [-0.66, 0.78, 2.10],
      rearLeft: [0.68, 0.92, -2.12],
      rearRight: [-0.68, 0.92, -2.12],
    },
    driverSeat: [0.38, 0.56, 0.02],
    cameraEye: [0.38, 1.25, 0.08],
    doorEntryLeft: [1.02, 0.05, 0.34],
    doorEntryRight: [-1.02, 0.05, 0.34],
    steeringWheelHandOffset: 0.185,
    dashTheme: 'modern-digital',
    doorOpenAngle: 1.02,
  },

  // Škoda Yeti 1.2 TSI (2010)
  // 1.2 TSI EA111, 105 PS, 175 Nm @ 1500–4100 d/d, 6 ileri manuel (MQ200).
  // Boş ağırlık 1405 kg, aks aralığı 2578 mm.
  yeti: {
    id: 'yeti',
    name: 'Škoda Yeti 2010',
    massKg: 1405,
    driveType: 'FWD',
    wheelbase: 2.578,
    trackWidth: 1.541,
    cgHeight: 0.66,
    gearRatios: [3.455, 1.955, 1.281, 0.979, 0.816, 0.673],
    reverseGearRatio: 3.182,
    finalDrive: 4.118,
    idleRpm: 800,
    redlineRpm: 6200,
    torqueCurve: [
      [800, 105], [1500, 175], [2500, 175], [3500, 175], [4100, 168],
      [4800, 156], [5600, 132], [6000, 118], [6200, 110],
    ],
    turboBoostBar: 0.85,
    springRate: 35000,
    damping: 3000,
    tireGrip: 1.00,
    cylinders: 4,
    wheelRadius: 0.33,
    topSpeedKmh: 185,
    lights: {
      frontLeft: [0.62, 0.76, 1.96],
      frontRight: [-0.62, 0.76, 1.96],
      rearLeft: [0.60, 0.90, -1.96],
      rearRight: [-0.60, 0.90, -1.96],
    },
    driverSeat: [0.30, 0.54, -0.26],
    cameraEye: [0.30, 1.21, -0.22],
    doorEntryLeft: [1.05, 0.05, 0.28],
    doorEntryRight: [-1.05, 0.05, 0.28],
    steeringWheelHandOffset: 0.185,
    dashTheme: 'modern-digital',
    doorOpenAngle: 1.02,
  },

  // VAZ-2101 "Jiguli" (1970–1980)
  // 1.2 L sıralı 4, 62 PS @ 5600 d/d, 87 Nm @ 3400 d/d, arkadan itiş.
  // Fabrikada 4 ileri; 5 ileri oranlar VAZ-2107 kutusundan alınmıştır
  // (oyun vites kuralı 5/6 ileri istiyor). Boş ağırlık 955 kg.
  vaz: {
    id: 'vaz',
    name: 'VAZ-2101 1970–1980',
    massKg: 955,
    driveType: 'RWD',
    wheelbase: 2.424,
    trackWidth: 1.349,
    cgHeight: 0.56,
    gearRatios: [3.667, 2.100, 1.361, 1.000, 0.820],
    reverseGearRatio: 3.530,
    finalDrive: 3.900,
    idleRpm: 750,
    redlineRpm: 5600,
    torqueCurve: [
      [750, 55], [1200, 72], [1800, 80], [2600, 85], [3400, 87],
      [4000, 84], [4600, 74], [5200, 62], [5600, 50],
    ],
    turboBoostBar: 0,
    springRate: 23000,
    damping: 2100,
    tireGrip: 0.92,
    cylinders: 4,
    wheelRadius: 0.29,
    topSpeedKmh: 140,
    lights: {
      frontLeft: [0.58, 0.60, 2.00],
      frontRight: [-0.58, 0.60, 2.00],
      rearLeft: [0.56, 0.60, -1.97],
      rearRight: [-0.56, 0.60, -1.97],
    },
    driverSeat: [0.35, 0.44, 0.10],
    cameraEye: [0.35, 1.08, 0.15],
    doorEntryLeft: [0.93, 0.03, 0.30],
    doorEntryRight: [-0.93, 0.03, 0.30],
    steeringWheelHandOffset: 0.20,
    dashTheme: 'classic-analog',
    doorOpenAngle: 1.08,
  },

  // Volkswagen Crafter 2.0 TDI (2017+ panelvan)
  // 2.0 TDI EA288, 177 PS, 410 Nm @ 1500–2250 d/d, 6 ileri manuel.
  // Boş ağırlık 2447 kg, aks aralığı 3640 mm. Far/stop konumları
  // crafter-parts.txt içindeki gerçek düğüm merkezlerinden okundu.
  crafter: {
    id: 'crafter',
    name: 'Volkswagen Crafter',
    massKg: 2447,
    driveType: 'FWD',
    wheelbase: 3.640,
    trackWidth: 1.720,
    cgHeight: 0.95,
    gearRatios: [4.816, 2.907, 1.826, 1.344, 1.000, 0.792],
    reverseGearRatio: 4.545,
    finalDrive: 4.060,
    idleRpm: 800,
    redlineRpm: 5000,
    torqueCurve: [
      [800, 190], [1200, 330], [1500, 410], [1800, 410], [2250, 410],
      [3000, 395], [3800, 350], [4400, 300], [5000, 240],
    ],
    turboBoostBar: 1.40,
    springRate: 52000,
    damping: 4800,
    tireGrip: 0.98,
    cylinders: 4,
    wheelRadius: 0.36,
    topSpeedKmh: 160,
    lights: {
      frontLeft: [0.72, 0.72, 2.44],
      frontRight: [-0.72, 0.72, 2.44],
      rearLeft: [0.70, 1.09, -2.55],
      rearRight: [-0.70, 1.09, -2.55],
    },
    driverSeat: [0.42, 0.78, 1.06],
    cameraEye: [0.42, 1.42, 1.14],
    doorEntryLeft: [1.12, 0.30, 0.30],
    doorEntryRight: [-1.12, 0.30, 0.30],
    steeringWheelHandOffset: 0.19,
    dashTheme: 'commercial-green',
    doorOpenAngle: 1.02,
  },

  // Chevrolet Kodiak C70 (1990–2002)
  // Caterpillar 3126 7.2 L sıralı 6 turbo dizel, 210 PS @ 2200 d/d,
  // 950 Nm @ 1300 d/d, 6 ileri manuel (Eaton Fuller), arkadan itiş.
  // Şasi-kabin boş ağırlığı ~6500 kg, aks aralığı 4800 mm (parça
  // dosyasındaki teker merkezleriyle doğrulandı: 2.788 + 2.010).
  kodiak: {
    id: 'kodiak',
    name: 'Chevrolet Kodiak C70',
    massKg: 6500,
    driveType: 'RWD',
    wheelbase: 4.800,
    trackWidth: 2.030,
    cgHeight: 1.25,
    gearRatios: [6.320, 3.480, 1.860, 1.280, 1.000, 0.750],
    reverseGearRatio: 6.500,
    finalDrive: 4.880,
    idleRpm: 700,
    redlineRpm: 2800,
    torqueCurve: [
      [700, 480], [900, 700], [1100, 860], [1300, 950], [1700, 950],
      [2100, 920], [2500, 820], [2800, 700],
    ],
    turboBoostBar: 1.20,
    springRate: 150000,
    damping: 13000,
    tireGrip: 0.95,
    cylinders: 6,
    wheelRadius: 0.50,
    topSpeedKmh: 120,
    lights: {
      frontLeft: [0.95, 0.95, 3.35],
      frontRight: [-0.95, 0.95, 3.35],
      rearLeft: [0.92, 1.05, -3.35],
      rearRight: [-0.92, 1.05, -3.35],
    },
    driverSeat: [0.54, 1.38, 2.34],
    cameraEye: [0.54, 2.12, 2.42],
    doorEntryLeft: [1.32, 0.45, 0.50],
    doorEntryRight: [-1.32, 0.45, 0.50],
    steeringWheelHandOffset: 0.25,
    dashTheme: 'classic-analog',
    doorOpenAngle: 1.10,
  },

  // TUSAŞ MMU KAAN
  // 2 × General Electric F110-GE-129 turbofan (her biri 129 kN itki).
  // Boş ağırlık ~21 000 kg. Dişli kutusu yoktur: gearRatios/finalDrive
  // doğrudan tahrik (1.0) olarak modellenir. torqueCurve, HUD ve testler
  // için "itki × 0.5 m sanal teker yarıçapı" eşdeğeri N·m cinsindendir.
  kaan: {
    id: 'kaan',
    name: 'TUSAŞ MMU KAAN',
    massKg: 21000,
    driveType: 'JET',
    wheelbase: 6.500,
    trackWidth: 4.000,
    cgHeight: 1.60,
    gearRatios: [1.0],
    reverseGearRatio: 1.0,
    finalDrive: 1.0,
    idleRpm: 4200,
    redlineRpm: 10000,
    torqueCurve: [
      [4200, 18000], [5500, 45000], [7000, 78000], [8500, 110000], [10000, 129000],
    ],
    turboBoostBar: 0,
    springRate: 180000,
    damping: 20000,
    tireGrip: 0.60,
    cylinders: 0,
    engines: 2,
    thrustKn: 258,
    afterburner: true,
    wheelRadius: 0.62,
    topSpeedKmh: 1800,
    lights: {
      frontLeft: [1.25, 2.15, 8.55],
      frontRight: [-1.25, 2.15, 8.55],
      rearLeft: [1.45, 2.30, -8.60],
      rearRight: [-1.45, 2.30, -8.60],
    },
    driverSeat: [0, 3.43, 4.80],
    cameraEye: [0, 4.15, 4.80],
    doorEntryLeft: [2.00, 0.00, 4.65],
    doorEntryRight: [-2.00, 0.00, 4.65],
    steeringWheelHandOffset: 0.12, // yan çubuk (side-stick) kavrama yarıçapı
    dashTheme: 'fighter-hud',
    doorOpenAngle: 1.35,
  },
};

// id ile gerçek fabrika verisini döndürür. Bilinmeyen id'de null döner;
// böylece çağıran taraf güvenli biçimde varsayılana düşebilir.
export function getVehicleSpec(id) {
  if (!id) return null;
  if (typeof id === 'object') {
    if (id.id && VEHICLE_SPECS[id.id]) return VEHICLE_SPECS[id.id];
    return id.massKg ? id : null;
  }
  return VEHICLE_SPECS[String(id).trim().toLowerCase()] ?? null;
}
