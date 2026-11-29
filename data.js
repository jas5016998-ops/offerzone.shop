window.APP_DATA = {
  defaultSettings: {
    storeName: 'Offer Zonee',
    domain: 'offer-zonee.shop',
    supportEmail: 'support@offer-zonee.shop',
    supportPhone: '+91 98765 43210',
    businessAddress: 'Station Road, Haibargaon, Nagaon, Assam - 782123, India',
    businessHours: 'Mon - Sat, 10:00 AM - 7:00 PM IST',
    metaPixelId: '',
    returnDays: '7 Days',
    shippingWindow: '3 - 5 Business Days',
    codAvailable: true,
    payment: {
      upiId: 'offerzonee@ybl',
      payeeName: 'OfferZone',
      txNotePrefix: 'OrderNo: ',
      qrImage: '',
      enableGpay: true,
      enablePhonePe: true,
      enablePaytm: true,
      enableBhim: true,
      enableWhatsapp: true,
      enableScanQr: true,
      enableCod: true,
      requireUtrOnUpi: false
    }
  },

  primaryCategories: [
    {
      id: 'for-you',
      label: 'For You',
      image: 'assets/cat-foryou.png',
      badge: ''
    },
    {
      id: 'western-wear',
      label: 'Western Wear',
      image: 'assets/cat-western.png',
      badge: ''
    },
    {
      id: 'cases-covers',
      label: 'Cases & Covers',
      image: 'assets/cat-cases.png',
      badge: ''
    },
    {
      id: 'trending',
      label: 'Trending',
      image: 'assets/cat-trending.png',
      badge: ''
    },
    {
      id: 'gold',
      label: 'Gold',
      image: 'assets/cat-gold.png',
      badge: '+ Gold'
    }
  ],

  subCategories: [
    {
      id: 'face-wash',
      label: 'Face Wash',
      image: 'assets/sub-facewash.png'
    },
    {
      id: 'bangles',
      label: 'Bangles & Bracelets',
      image: 'assets/sub-bangles.png'
    },
    {
      id: 'kurti-dupatta',
      label: 'Kurti With Dupatta &...',
      image: 'assets/sub-kurti-dup.png'
    },
    {
      id: 'kurtis-kurtas',
      label: 'Kurtis & Kurtas',
      image: 'assets/sub-kurtis.png'
    },
    {
      id: 'flats',
      label: 'Flats',
      image: 'assets/sub-flats.png'
    }
  ],

  products: [
    {
      id: 'M-101',
      title: 'Royal Blue Georgette A-line Keyhole Maxi Dress',
      image: 'assets/prod-dress.jpg',
      primaryCat: 'for-you',
      subCat: 'kurtis-kurtas',
      tags: ['Georgette', 'A-line'],
      isAd: false,
      isMall: false,
      timerSeconds: 0,
      price: 835,
      mrp: null,
      discountPct: null,
      offerPrice: 777,
      offerText: '₹777 with 1 Special Offer',
      rating: '4.2',
      ratingCount: '2,505',
      sizes: ['S', 'M', 'L', 'XL', 'XXL'],
      styles: ['Royal Blue - Keyhole Neck', 'Midnight Navy - A-line', 'Bottle Green - Flare'],
      specs: {
        Fabric: 'Georgette (Soft Crepe Lining)',
        'Sleeve Length': 'Long Sleeves',
        Pattern: 'Solid A-line',
        Length: 'Maxi / Ankle Length',
        Country: 'India'
      },
      deliveryDays: '3-5 Days',
      videoDuration: '0:28'
    },
    {
      id: 'M-102',
      title: 'Ghar Soaps Magic Face Wash Saffron & Lactic Acid (Pack of 2)',
      image: 'assets/prod-facewash.png',
      primaryCat: 'for-you',
      subCat: 'face-wash',
      tags: ['Ghar Soaps', 'Face Wash'],
      isAd: true,
      isMall: true,
      timerSeconds: 30225, // 08h : 23m : 45s
      price: 508,
      mrp: 666,
      discountPct: 24,
      offerPrice: 467,
      offerText: '₹467 with 1 Special Offer',
      rating: '4.3',
      ratingCount: '14,976',
      sizes: ['100ml (Pack of 2)', '100ml (Single)', '200ml Combo'],
      styles: ['Saffron + Lactic Acid', 'Sandalwood + Aloe Vera'],
      specs: {
        Brand: 'Ghar Soaps (Verified Mall)',
        'Skin Type': 'All Skin Types',
        Concern: 'De-Tan & Brightening',
        Quantity: '2 x 100 ml',
        Country: 'India'
      },
      deliveryDays: '2-4 Days',
      videoDuration: '0:34'
    },
    {
      id: 'M-103',
      title: 'Navy Blue Embroidered Kurti With Pant & Dupatta Set',
      image: 'assets/prod-kurti-dup.jpg',
      primaryCat: 'trending',
      subCat: 'kurti-dupatta',
      tags: ['Rayon', 'Kurti Set'],
      isAd: false,
      isMall: true,
      timerSeconds: 18410,
      price: 649,
      mrp: 1299,
      discountPct: 50,
      offerPrice: 599,
      offerText: '₹599 with 1 Special Offer',
      rating: '4.4',
      ratingCount: '6,820',
      sizes: ['S', 'M', 'L', 'XL', 'XXL'],
      styles: ['Navy Blue Zari', 'Rama Green Zari', 'Maroon Festive'],
      specs: {
        Fabric: 'Viscose Rayon',
        'Set Type': 'Kurti, Pant & Dupatta',
        Occasion: 'Festive & Party',
        Neck: 'Round Embroidered',
        Country: 'India'
      },
      deliveryDays: '3-5 Days',
      videoDuration: '0:42'
    },
    {
      id: 'M-104',
      title: 'Pastel Pink Puff Sleeve Smocked Western Crop Top',
      image: 'assets/prod-western.jpg',
      primaryCat: 'western-wear',
      subCat: 'kurtis-kurtas',
      tags: ['Western', 'Puff Sleeve'],
      isAd: false,
      isMall: false,
      timerSeconds: 0,
      price: 342,
      mrp: 599,
      discountPct: 43,
      offerPrice: 309,
      offerText: '₹309 with 1 Special Offer',
      rating: '4.1',
      ratingCount: '3,410',
      sizes: ['XS', 'S', 'M', 'L', 'XL'],
      styles: ['Pastel Pink', 'Lavender Mist', 'Classic White'],
      specs: {
        Fabric: 'Cotton Blend',
        Sleeve: 'Short Puff Sleeve',
        Neckline: 'Square Neck',
        Fit: 'Slim Smocked Fit',
        Country: 'India'
      },
      deliveryDays: '3-4 Days',
      videoDuration: '0:21'
    },
    {
      id: 'M-105',
      title: 'Rajasthani Red & Gold Lac Bridal Bangles Combo Set',
      image: 'assets/prod-bangles.jpg',
      primaryCat: 'gold',
      subCat: 'bangles',
      tags: ['Gold Plated', 'Bangles'],
      isAd: false,
      isMall: false,
      timerSeconds: 0,
      price: 279,
      mrp: 499,
      discountPct: 44,
      offerPrice: 249,
      offerText: '₹249 with 1 Special Offer',
      rating: '4.5',
      ratingCount: '8,112',
      sizes: ['2.2', '2.4', '2.6', '2.8'],
      styles: ['Red & Gold Bridal', 'Maroon Velvet Kundan', 'Green Meenakari'],
      specs: {
        Material: 'Brass & Lac',
        Plating: '24K Micro Gold Look',
        'Set Count': '4 Bangles Set',
        Occasion: 'Wedding & Ethnic',
        Country: 'India'
      },
      deliveryDays: '4-6 Days',
      videoDuration: '0:19'
    },
    {
      id: 'M-106',
      title: 'White Bow Tie Comfortable Daily Flat Sandals',
      image: 'assets/prod-flats.jpg',
      primaryCat: 'trending',
      subCat: 'flats',
      tags: ['Flats', 'Comfort'],
      isAd: false,
      isMall: true,
      timerSeconds: 12190,
      price: 299,
      mrp: 549,
      discountPct: 46,
      offerPrice: 268,
      offerText: '₹268 with 1 Special Offer',
      rating: '4.2',
      ratingCount: '5,340',
      sizes: ['IND-4', 'IND-5', 'IND-6', 'IND-7', 'IND-8'],
      styles: ['Pearl White Bow', 'Nude Beige Bow', 'Black Classic'],
      specs: {
        Material: 'Synthetic Leather',
        Sole: 'Anti-Slip TPR',
        'Heel Type': 'Flat (0.5 inch)',
        Toe: 'Open Square Toe',
        Country: 'India'
      },
      deliveryDays: '3-5 Days',
      videoDuration: '0:25'
    },
    {
      id: 'M-107',
      title: 'Banarasi Green & Red Kanjivaram Silk Gold Border Saree',
      image: 'assets/prod-saree.jpg',
      primaryCat: 'gold',
      subCat: 'kurti-dupatta',
      tags: ['Gold', 'Silk Saree'],
      isAd: false,
      isMall: true,
      timerSeconds: 24500,
      price: 1149,
      mrp: 2299,
      discountPct: 50,
      offerPrice: 1069,
      offerText: '₹1,069 with 1 Special Offer',
      rating: '4.6',
      ratingCount: '9,840',
      sizes: ['Free Size (5.5m + 0.8m Blouse)'],
      styles: ['Emerald Green & Red', 'Royal Rani Pink', 'Golden Mustard'],
      specs: {
        Fabric: 'Soft Banarasi Silk',
        Border: 'Rich Gold Zari',
        Blouse: 'Unstitched Contrast Blouse',
        Length: '6.3 Meters Total',
        Country: 'India'
      },
      deliveryDays: '3-5 Days',
      videoDuration: '0:38'
    },
    {
      id: 'M-108',
      title: 'Shockproof Clear & Pastel Matte Camera Guard Back Cover',
      image: 'assets/prod-cases.jpg',
      primaryCat: 'cases-covers',
      subCat: 'face-wash',
      tags: ['Shockproof', 'Cases'],
      isAd: false,
      isMall: false,
      timerSeconds: 0,
      price: 169,
      mrp: 399,
      discountPct: 58,
      offerPrice: 145,
      offerText: '₹145 with 1 Special Offer',
      rating: '4.3',
      ratingCount: '11,204',
      sizes: ['iPhone 13/14/15', 'Samsung A54/S23', 'Redmi Note 13', 'Realme 12 Pro'],
      styles: ['Mint Pastel + Clear Pack', 'Crystal Clear', 'Lavender Matte'],
      specs: {
        Material: 'Hybrid TPU + PC',
        Protection: 'Raised Camera Bump',
        Finish: 'Anti-Yellow Matte',
        Compatibility: 'Multi-Model Selectable',
        Country: 'India'
      },
      deliveryDays: '2-4 Days',
      videoDuration: '0:17'
    }
  ],

  locations: [
    { city: 'Nagaon', pin: '782123', state: 'Assam' },
    { city: 'Guwahati', pin: '781001', state: 'Assam' },
    { city: 'New Delhi', pin: '110001', state: 'Delhi' },
    { city: 'Mumbai', pin: '400001', state: 'Maharashtra' },
    { city: 'Bengaluru', pin: '560001', state: 'Karnataka' },
    { city: 'Kolkata', pin: '700001', state: 'West Bengal' }
  ],

  defaultCart: [
    {
      productId: 'M-101',
      size: 'M',
      style: 'Royal Blue - Keyhole Neck',
      qty: 1
    },
    {
      productId: 'M-102',
      size: '100ml (Pack of 2)',
      style: 'Saffron + Lactic Acid',
      qty: 1
    },
    {
      productId: 'M-106',
      size: 'IND-6',
      style: 'Pearl White Bow',
      qty: 1
    }
  ],

  defaultOrders: [
    {
      orderId: 'OZ-904821',
      date: '25 Nov 2026',
      status: 'Out for Delivery',
      customerName: 'Rahul Sharma',
      customerPhone: '9876543210',
      addressLine: 'Near Station Road, Haibargaon',
      deliveryTo: 'Nagaon - 782123',
      paymentMethod: 'Cash on Delivery',
      items: [
        {
          productId: 'M-103',
          size: 'L',
          style: 'Navy Blue Zari',
          qty: 1,
          pricePaid: 599
        }
      ]
    }
  ]
};
