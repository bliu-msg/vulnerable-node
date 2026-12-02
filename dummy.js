// This file contains dummy information data

var dummy_info = {
  // Customer module configs
  "users": [
    {
      "username": "admin",
      "password": "admin"
    },
    {
      "username": "roberto",
      "password": "asdfpiuw981"
    }
  ],

  "products": [
    {
      "name": "My public privacy",
      "description": "Grant privacy in public to watch your favorite programs",
      "price": parseInt(Math.random() * 100),
      "image": "product_1.jpg"
    },
    {
      "name": "The USB rocket",
      "description": "Be happy with your USB rocket. Functionality: none. Usability: none. The best choice!",
      "price": parseInt(Math.random() * 100),
      "image": "product_2.jpg"
    },
    {
      "name": "Walker watermelons",
      "description": "Take a walk your watermelons and make it feel comfortable.",
      "price": parseInt(Math.random() * 100),
      "image": "product_3.jpg"
    },
    {
      "name": "Potty Putter",
      "description": "The game for the avid golfers!",
      "price": 20,
      "image": "product_4.jpg"
    },
    {
      "name": "Phone Fingers",
      "description": "Phone fingers work perfectly well with iPhone's touch screen and prevent fingerprints and smudges",
      "price": 3,
      "image": "product_5.jpg"
    },
    {
      "name": "Daddle",
      "description": "Be the best father with Daddle: dad's saddle for horsing around.",
      "price": parseInt(Math.random() * 100),
      "image": "product_6.jpg"
    },
    {
      "name": "HD Vision",
      "description": "Reality is not enough for you? Improve your live with the HD vision glasses.",
      "price": parseInt(Math.random() * 100),
      "image": "product_7.jpg"
    },
    {
      "name": "Hangs free",
      "description": "Say goodbye to the cumbersome cables with the authentic hands free.",
      "price": parseInt(Math.random() * 100),
      "image": "product_8.jpg"
    }
  ],

  "privateUsers": [
    {
      "id": 1,
      "username": "admin",
      "email": "admin@vulnerable-node.local",
      "role": "superadmin",
      "apiKey": "qa-fake-api-key-admin-0001",
      "note": "Internal superadmin account (QA fixture)"
    },
    {
      "id": 2,
      "username": "roberto",
      "email": "roberto@vulnerable-node.local",
      "role": "customer",
      "apiKey": "qa-fake-api-key-roberto-0002",
      "note": "Standard customer account (QA fixture)"
    },
    {
      "id": 3,
      "username": "qa-analyst",
      "email": "qa-analyst@vulnerable-node.local",
      "role": "qa",
      "apiKey": "qa-fake-api-key-analyst-0003",
      "note": "Authenticated QA scanner test identity"
    }
  ]
}

module.exports = dummy_info;