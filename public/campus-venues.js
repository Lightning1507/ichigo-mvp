export const momoAlbum = 'https://img.mservice.com.vn/common/u/2e02fb5fe4f64fb55bc713540643c6f8eae702d101cea8c59afc49cfc505fc37/';
export const momoAlbum2 = 'https://img.mservice.com.vn/common/u/05e07d15ed1a84ee51cdfe60756960e55412b5dcd748a2e496a53522eb6597fa/';
const momo = id => `https://www.momo.vn/page/${id}`;
const guide = slug => `https://homnayangi.app/quan/${slug}`;

export const moreCampusRestaurants = [
  {
    id: 'hanoi-zin-chicken', name: 'Zin Chicken', area: '60 Lê Thanh Nghị',
    source: guide('zin-chicken-0217da'),
    image: 'https://mms.img.susercontent.com/vn-11134259-820l4-mgrkixcnk3yhf2@resize_ss640x400!@crop_w640_h400_cT',
    imageSource: 'https://shopeefood.vn/ha-noi/zin-chicken-ga-ran-han-quoc-60-le-thanh-nghi', imageAlt: 'Logo Zin Chicken từ trang chi nhánh 60 Lê Thanh Nghị',
    wait: 10, dish: 'Gà rán Hàn Quốc', typicalPrice: 100000
  },
  {
    id: 'hanoi-ga-zon', name: 'Cơm Gà Zòn', area: '28 ngõ 183 Trần Đại Nghĩa',
    source: guide('com-ga-zon-dd1fb2'),
    image: 'https://static.riviu.vn/image/2021/05/03/ec7eb0b79a38e8b326a91088cea041ff_output.jpeg',
    imageSource: 'https://riviu.vn/com-ga-ngon-bo-re-146770',
    wait: 10, dish: 'Cơm gà da giòn', typicalPrice: 35000
  },
  {
    id: 'hanoi-ririmimi', name: 'Buffet gà rán RiRiMiMi', area: '95 Lê Thanh Nghị',
    source: guide('buffet-ga-ran-ririmimi-98e531'),
    image: 'https://cdn-images.vtv.vn/thumb_w/1200/66349b6076cb4dee98746cf1/2025/06/11/package-media-59171637478404743647916.png',
    imageSource: 'https://vtv.vn/doi-song/ririmimi-mo-rong-chuoi-nhuong-quyen-buffet-ga-ran-dai-loan-hang-dau-tai-viet-nam-20250611144038163.htm',
    imageAlt: 'Ảnh món ăn của thương hiệu RiRiMiMi',
    wait: 12, dish: 'Buffet gà rán', typicalPrice: 169000
  },
  {
    id: 'hanoi-my-beo', name: 'Bún đậu My Béo', area: '7 ngõ 94 Trần Đại Nghĩa',
    source: guide('bun-dau-my-beo-c4efad'), wait: 8, dish: 'Bún đậu mắm tôm', typicalPrice: 50000
  },
  {
    id: 'hanoi-vi-nha', name: 'Xôi & Bánh mì Vị Nhà', area: '110 E3 Lê Thanh Nghị',
    source: guide('xoi-banh-mi-vi-nha-f6e094'),
    image: 'https://mms.img.susercontent.com/vn-11134513-81ztc-mpah1cqex3wi39@resize_ss400x300!@crop_w400_h300_cT',
    imageSource: 'https://shopeefood.vn/ha-noi/xoi-banh-mi-vi-nha-le-thanh-nghi',
    wait: 7, dish: 'Xôi xéo'
  },
  {
    id: 'hanoi-kfc-ltn', name: 'KFC Lê Thanh Nghị', area: '170 Lê Thanh Nghị',
    source: 'https://places.vn/dia-diem/kfc-pho-le-thanh-nghi-170-pho-le-thanh-nghi-p-dong-tam-q-hai-ba-trung-tp-phuong-bach-mai-ha-noi',
    image: 'https://mms.img.susercontent.com/vn-11134513-81ztc-mt6c9kdwml1k24@resize_ss400x300!@crop_w400_h300_cT',
    imageSource: 'https://shopeefood.vn/ha-noi/ga-ran-kfc-le-thanh-nghi', wait: 10, dish: 'Gà rán'
  },
  {
    id: 'hanoi-nam-phuong', name: 'Cơm tấm Sài Gòn Nam Phương', area: '102E6 Tạ Quang Bửu',
    source: momo(9799049), image: momoAlbum + 'f5fdfc9b-cc0c-48fe-a81a-d84cbcab09c6lfjxkkvt.jpg',
    wait: 8, dish: 'Cơm tấm', typicalPrice: 40000
  },
  {
    id: 'hanoi-bun-duc', name: 'Bún móng giò Đức', area: '1 ngõ 2 Tạ Quang Bửu',
    source: momo(9836761), image: momoAlbum + 'af36e9f9-a5ba-4633-b9d2-610aefa9dd1b3c5nq49v.jpg',
    wait: 8, dish: 'Bún móng giò', typicalPrice: 35000
  },
  {
    id: 'hanoi-com-tho-k2', name: 'Cơm Thố Bách Khoa · Tạ Quang Bửu', area: '111K2 ngõ 48 Tạ Quang Bửu',
    source: momo(1030226), image: momoAlbum2 + '54f7c8e2-b800-4b10-9344-fba91b9d3f31ne39lgi2.jpg',
    wait: 10, dish: 'Cơm thố', typicalPrice: 50000
  },
  {
    id: 'hanoi-com-tho-tdd', name: 'Cơm Thố Bách Khoa · Trần Đại Nghĩa', area: '157 Trần Đại Nghĩa',
    source: momo(1032376),
    image: 'https://attachment.momocdn.net/common/u/2e02fb5fe4f64fb55bc713540643c6f8eae702d101cea8c59afc49cfc505fc37/5b6c8f8a-63db-4838-bb3e-d39d3efee6ednjngx_4s.jpeg',
    wait: 10, dish: 'Cơm thố', typicalPrice: 60000
  },
  {
    id: 'hanoi-ba-tam', name: 'Bún riêu Bà Tam', area: '9A1 Tạ Quang Bửu',
    source: momo(9835806), image: momoAlbum + '6e7b36d0-38de-4772-bfa7-121dbdfede12kj1aihgb.jpeg',
    wait: 8, dish: 'Bún riêu', typicalPrice: 60000
  },
  {
    id: 'hanoi-bun-ca-cham', name: 'Bún cá chấm giòn', area: '11 Tạ Quang Bửu',
    source: momo(1047821), image: momoAlbum2 + '9ea3acc4-5396-4aca-b84b-dac52a86b5c02qbepxfa.jpg',
    wait: 8, dish: 'Bún cá chấm', typicalPrice: 45000
  },
  {
    id: 'hanoi-co-lien', name: 'Bún cá Cô Liên', area: '112K3 ngõ 48 Tạ Quang Bửu',
    source: momo(1028530), image: momoAlbum2 + 'b31b505b-3386-4a9e-a61a-c5e0f166ac2bpsedclj3.jpg',
    wait: 8, dish: 'Bún cá', typicalPrice: 50000
  },
  {
    id: 'hanoi-hong-dong', name: 'Bánh gối & Bánh xèo Hồng Đông', area: '3 ngách 2 ngõ 40 Tạ Quang Bửu',
    source: momo(9875962), image: 'https://cdn.mservice.io/static/gcs_onboarding/cbc7e-2023-03-07/KZlD70ylO5XVSsGcGIwp_1678178035900',
    wait: 8, dish: 'Bánh xèo', typicalPrice: 50000
  }
];
