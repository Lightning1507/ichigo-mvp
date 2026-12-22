export const places = [
  { id: 'C1', name: 'Nhà C1', x: 0, y: 0 },
  { id: 'D3', name: 'Giảng đường D3', x: 2, y: 2 },
  { id: 'D9', name: 'Giảng đường D9', x: 5, y: 1 },
  { id: 'B5', name: 'Nhà B5', x: 1, y: 5 },
  { id: 'KTX', name: 'Ký túc xá Bách Khoa', x: 6, y: 4 }
];

// Món đầu tiên dùng ảnh và giá gợi ý của quán. Hai món sau nằm trên cùng một hàng ảnh.
export const restaurants = [
  {
    id: 'com-ga', name: 'Cơm gà Góc Trường', area: 'Khu Trần Đại Nghĩa', wait: 5, x: 0, y: 3, photo: 'rice',
    menuPhotos: { sheet: 'com-ga-bun-ca', row: 'top' },
    menu: [
      { dish: 'Cơm gà nướng', price: 39000 },
      { dish: 'Cơm đùi gà xốt tiêu', price: 45000 },
      { dish: 'Cơm gà xé trộn rau', price: 36000 }
    ]
  },
  {
    id: 'bun-ca', name: 'Bún cá Ngõ Nhỏ', area: 'Khu Lê Thanh Nghị', wait: 7, x: 3, y: 0, photo: 'noodles',
    menuPhotos: { sheet: 'com-ga-bun-ca', row: 'bottom' },
    menu: [
      { dish: 'Bún cá giòn', price: 35000 },
      { dish: 'Bún cá chả cá', price: 42000 },
      { dish: 'Bún cá thêm rau', price: 38000 }
    ]
  },
  {
    id: 'banh-mi', name: 'Bếp Bánh Mì', area: 'Khu cổng Bách Khoa', wait: 4, x: 5, y: 2, photo: 'bread',
    menuPhotos: { sheet: 'banh-mi-chay', row: 'top' },
    menu: [
      { dish: 'Bánh mì gà xé', price: 28000 },
      { dish: 'Bánh mì trứng ốp la', price: 22000 },
      { dish: 'Bánh mì thịt nướng', price: 32000 }
    ]
  },
  {
    id: 'com-chay', name: 'Bếp Chay Mộc', area: 'Khu Tạ Quang Bửu', wait: 8, x: 4, y: 5, photo: 'vegetables',
    menuPhotos: { sheet: 'banh-mi-chay', row: 'bottom' },
    menu: [
      { dish: 'Cơm đậu sốt nấm', price: 37000 },
      { dish: 'Cơm nấm kho tiêu', price: 39000 },
      { dish: 'Bún trộn chay', price: 35000 }
    ]
  },
  {
    id: 'pho-bo', name: 'Góc Phở Trưa', area: 'Khu Lê Thanh Nghị', wait: 10, x: 6, y: 2, photo: 'pho',
    menuPhotos: { sheet: 'pho-com-rang', row: 'top' },
    menu: [
      { dish: 'Phở bò tái', price: 45000 },
      { dish: 'Phở bò chín', price: 45000 },
      { dish: 'Phở tái gầu', price: 55000 }
    ]
  },
  {
    id: 'com-rang', name: 'Cơm Rang Bếp Nhỏ', area: 'Khu ký túc xá', wait: 9, x: 7, y: 4, photo: 'fried-rice',
    menuPhotos: { sheet: 'pho-com-rang', row: 'bottom' },
    menu: [
      { dish: 'Cơm rang trứng', price: 32000 },
      { dish: 'Cơm rang dưa bò', price: 42000 },
      { dish: 'Cơm rang gà rau củ', price: 39000 }
    ]
  },
  {
    id: 'bun-cha', name: 'Bún Chả Bếp Than', area: 'Khu Trần Đại Nghĩa', wait: 9, x: 1, y: 4, photo: 'bun-cha',
    menuPhotos: { sheet: 'bun-cha-xoi', row: 'top' },
    menu: [
      { dish: 'Bún chả nướng', price: 42000 },
      { dish: 'Bún chả nem rán', price: 52000 },
      { dish: 'Bún chả thêm thịt', price: 55000 }
    ]
  },
  {
    id: 'xoi-ga', name: 'Xôi Gà Sân Trường', area: 'Khu cổng Bách Khoa', wait: 6, x: 5, y: 0, photo: 'xoi-ga',
    menuPhotos: { sheet: 'bun-cha-xoi', row: 'bottom' },
    menu: [
      { dish: 'Xôi gà xé', price: 25000 },
      { dish: 'Xôi gà trứng kho', price: 32000 },
      { dish: 'Xôi chả lụa', price: 28000 }
    ]
  },
  {
    id: 'mi-van-than', name: 'Mì Vằn Thắn Góc Phố', area: 'Khu Tạ Quang Bửu', wait: 12, x: 4, y: 4, photo: 'mi-van-than',
    menuPhotos: { sheet: 'mi-chao', row: 'top' },
    menu: [
      { dish: 'Mì vằn thắn xá xíu', price: 43000 },
      { dish: 'Mì vằn thắn trộn', price: 45000 },
      { dish: 'Mì sủi cảo tôm thịt', price: 49000 }
    ]
  },
  {
    id: 'chao-suon', name: 'Cháo Sườn Đầu Ngõ', area: 'Khu ký túc xá', wait: 8, x: 6, y: 5, photo: 'chao-suon',
    menuPhotos: { sheet: 'mi-chao', row: 'bottom' },
    menu: [
      { dish: 'Cháo sườn ăn kèm quẩy', price: 27000 },
      { dish: 'Cháo sườn ruốc', price: 30000 },
      { dish: 'Cháo sườn trứng cút', price: 32000 }
    ]
  }
].map(restaurant => ({ ...restaurant, dish: restaurant.menu[0].dish, price: restaurant.menu[0].price }));

export const tasteOptions = ['Thanh vị', 'Đậm vị', 'Ăn cay', 'Thích đồ giòn', 'Nhiều rau'];
export const needOptions = ['Ít dầu', 'Không cay', 'Ăn chay', 'Không hành', 'Khẩu phần lớn'];
export const emptyProfile = { tastes: [], budget: null, needs: [] };

export const demoReviews = [
  { id: 'sample-1', restaurantId: 'com-ga', alias: 'Mai Anh', dish: 'Cơm gà nướng', price: 39000, date: '2025-11-16', rating: 4, liked: 'Gà mềm, phần cơm đủ no và có dưa góp ăn kèm.', note: 'Hôm mình ghé, quán đông hơn sau 12 giờ.', authorProfile: { tastes: ['Đậm vị'], budget: 40000, needs: ['Khẩu phần lớn'] } },
  { id: 'sample-2', restaurantId: 'bun-ca', alias: 'Minh Hoàng', dish: 'Bún cá giòn', price: 35000, date: '2025-11-18', rating: 4, liked: 'Nước dùng thanh, cá được để riêng nên vẫn giòn.', note: 'Có thể dặn cô chủ để ớt riêng.', authorProfile: { tastes: ['Thanh vị', 'Thích đồ giòn'], budget: 40000, needs: ['Không cay'] } },
  { id: 'sample-3', restaurantId: 'banh-mi', alias: 'Hà Linh', dish: 'Bánh mì gà xé', price: 28000, date: '2025-11-19', rating: 5, liked: 'Bánh nóng, nhiều dưa chuột và đóng gói nhanh.', note: 'Quán bán mang đi là chính.', authorProfile: { tastes: ['Thích đồ giòn'], budget: 30000, needs: ['Ít dầu'] } },
  { id: 'sample-4', restaurantId: 'com-chay', alias: 'Thu Trang', dish: 'Cơm đậu sốt nấm', price: 37000, date: '2025-11-20', rating: 4, liked: 'Sốt nấm vừa miệng, có thêm hai món rau.', note: 'Chỗ ngồi hơi ít vào buổi trưa.', authorProfile: { tastes: ['Nhiều rau', 'Thanh vị'], budget: 40000, needs: ['Ăn chay', 'Ít dầu'] } },
  { id: 'sample-5', restaurantId: 'bun-cha', alias: 'Linh Chi', dish: 'Bún chả nướng', price: 42000, date: '2026-11-21', rating: 5, liked: 'Chả nướng thơm, rau để riêng nên dễ ăn.', note: 'Mình gọi thêm bún vì đi cùng bạn.', authorProfile: { tastes: ['Đậm vị', 'Nhiều rau'], budget: 45000, needs: ['Khẩu phần lớn'] } },
  { id: 'sample-6', restaurantId: 'bun-cha', alias: 'Khánh Toàn', dish: 'Bún chả nướng', price: 42000, date: '2026-11-18', rating: 4, liked: 'Nước chấm vừa miệng, chả viên còn nóng.', note: 'Chỗ ngồi sát bếp hơi nóng vào buổi trưa.', authorProfile: { tastes: ['Đậm vị'], budget: 50000, needs: ['Không cay'] } },
  { id: 'sample-7', restaurantId: 'xoi-ga', alias: 'Ngọc Hà', dish: 'Xôi gà xé', price: 25000, date: '2026-11-20', rating: 4, liked: 'Xôi dẻo, hành phi giòn và gói mang đi tiện.', note: 'Có thể dặn để hành riêng.', authorProfile: { tastes: ['Thích đồ giòn'], budget: 30000, needs: ['Không hành'] } },
  { id: 'sample-8', restaurantId: 'mi-van-than', alias: 'Đức Anh', dish: 'Mì vằn thắn xá xíu', price: 43000, date: '2026-11-22', rating: 5, liked: 'Sợi mì dai, vằn thắn có lớp vỏ mỏng.', note: 'Mình đợi món khoảng 12 phút hôm quán đông.', authorProfile: { tastes: ['Thanh vị'], budget: 45000, needs: ['Ít dầu'] } }
].map(row => ({ ...row, example: true }));

export const haiYenExampleReview = {
  id: 'campus-example-d2a', restaurantId: 'hanoi-hai-yen', alias: 'Minh Anh',
  dish: 'Cơm suất', price: 35000, rating: 4, date: '2025-11-18', visitTime: '11:50', waitMinutes: 8,
  liked: 'Suất cơm có rau giá 35k. Mình hay chọn suất này vì có cả rau với canh, ăn vừa no.',
  note: 'Hôm mình ghé chờ tầm 8 phút.',
  authorProfile: { tastes: ['Nhiều rau'], budget: 40000, needs: ['Không cay'] },
  example: true
};

export const campusExampleReviews = [
  { restaurantId: 'hanoi-a15', alias: 'Tuấn', dish: 'Cơm suất', price: 35000, rating: 4, visitTime: '11:57', waitMinutes: 8,
    liked: 'Suất mình lấy có thịt, rau với canh. Ăn xong vừa no để còn về học.' },
  { restaurantId: 'hanoi-hai-yen', alias: 'Linh', dish: 'Cơm suất', price: 38000, rating: 4, visitTime: '12:05', waitMinutes: 12,
    liked: 'Mình gọi cơm với trứng và thịt. Canh vẫn nóng, nhưng lúc mình tới phải xếp hàng một lúc.' },
  { restaurantId: 'hanoi-kombo', alias: 'Quang', dish: 'Cơm niêu bò', price: 65000, rating: 4,
    liked: 'Phần cháy ở đáy giòn. Mình xin để sốt riêng nên ăn tới cuối vẫn còn giòn.' },
  { restaurantId: 'hanoi-lotteria', alias: 'Hà', dish: 'Cơm gà', price: 48000, rating: 4,
    liked: 'Gọi cơm gà cho nhanh. Suất vừa bụng, lúc trưa kiếm bàn mất thêm chút.' },
  { restaurantId: 'hanoi-popeyes', alias: 'Hoàng', dish: 'Gà rán', price: 55000, rating: 4,
    liked: 'Gà mới rán nên vỏ còn giòn. Suất cay cay hơn mình nghĩ.' },
  { restaurantId: 'hanoi-xoi-yen', alias: 'Trang', dish: 'Xôi gà', price: 40000, rating: 5,
    liked: 'Hộp xôi khá đầy, mình ăn nửa hộp đã thấy no. Mua mang đi tiện hơn.' },
  { restaurantId: 'hanoi-phu-cuong', alias: 'Thảo', dish: 'Bánh tráng cuốn thịt heo', price: 85000, rating: 4,
    liked: 'Rau nhiều, cuốn mấy miếng vẫn còn rau. Mắm hơi đậm nên mình chấm ít.' },
  { restaurantId: 'hanoi-dung-hanh', alias: 'Huy', dish: 'Bánh mì giò chả', price: 25000, rating: 5,
    liked: 'Bánh gọn, cầm đi ăn được. Hôm mình ghé chả cắt khá dày.' },
  { restaurantId: 'hanoi-chuc-thuy', alias: 'Phương', dish: 'Bún ốc', price: 50000, rating: 4,
    liked: 'Nước dùng hơi chua, ăn với rau hợp. Mình gọi bát thường là đủ.' },
  { restaurantId: 'hanoi-zin-chicken', alias: 'Vũ', dish: 'Gà rán sốt bơ tỏi', price: 105000, rating: 4,
    liked: 'Đi hai đứa gọi chung gà với khoai. Sốt bơ tỏi thơm nhưng hơi ngọt với mình.' },
  { restaurantId: 'hanoi-ga-zon', alias: 'Khánh', dish: 'Cơm gà da giòn', price: 35000, rating: 5,
    liked: 'Da gà giòn thật, cơm có dưa ăn đỡ ngấy. Mình ghé trước 12 giờ thì lấy suất khá nhanh.' },
  { restaurantId: 'hanoi-ririmimi', alias: 'Duy', dish: 'Buffet gà rán', price: 169000, rating: 4,
    liked: 'Gà gọi từng lượt nên ra còn nóng. Đi lúc nghỉ trưa ngắn thì hơi vội.' },
  { restaurantId: 'hanoi-my-beo', alias: 'Vy', dish: 'Bún đậu đầy đủ', price: 50000, rating: 4,
    liked: 'Mẹt có chả cốm với thịt, đậu ra còn nóng. Lần sau mình sẽ xin ít mắm hơn.' },
  { restaurantId: 'hanoi-vi-nha', alias: 'Đạt', dish: 'Xôi xéo', price: 25000, rating: 4,
    liked: 'Xôi mềm, hành phi nhiều. Mình mua mang về giảng đường ăn giữa hai tiết.' },
  { restaurantId: 'hanoi-kfc-ltn', alias: 'An', dish: 'Gà rán', price: 55000, rating: 3,
    liked: 'Miếng gà còn nóng, khoai hơi mềm. Giờ trưa mình đợi lâu hơn lần trước.' },
  { restaurantId: 'hanoi-nam-phuong', alias: 'My', dish: 'Cơm tấm sườn', price: 40000, rating: 4,
    liked: 'Sườn nêm vừa miệng, đồ chua ăn kèm đỡ ngấy. Mình xin thêm chút nước mắm.' },
  { restaurantId: 'hanoi-bun-duc', alias: 'Nghĩa', dish: 'Bún móng giò', price: 35000, rating: 4,
    liked: 'Bát thường cũng nhiều bún. Móng giò mềm, mình ăn hết mà chưa cần gọi thêm.' },
  { restaurantId: 'hanoi-com-tho-k2', alias: 'Lan', dish: 'Cơm thố gà', price: 50000, rating: 4,
    liked: 'Cơm nóng, có chút cháy ở dưới. Rau ít hơn mình tưởng.' },
  { restaurantId: 'hanoi-com-tho-tdd', alias: 'Tùng', dish: 'Cơm thố', price: 60000, rating: 3,
    liked: 'Suất đầy và dễ mang đi. Hôm đông mình phải hỏi lại mới biết còn phải đợi.' },
  { restaurantId: 'hanoi-ba-tam', alias: 'Bình', dish: 'Bún riêu', price: 60000, rating: 4,
    liked: 'Nước riêu hơi chua, có đậu và rau sống. Mình ăn bát thường thấy vừa.' },
  { restaurantId: 'hanoi-bun-ca-cham', alias: 'Mai', dish: 'Bún cá chấm', price: 45000, rating: 5,
    liked: 'Cá để riêng nên tới cuối vẫn giòn. Mình chấm từng miếng, không đổ hết vào bát.' },
  { restaurantId: 'hanoi-co-lien', alias: 'Sơn', dish: 'Bún cá', price: 50000, rating: 4,
    liked: 'Nước dùng dễ ăn, cá không bị tanh. Hôm mình tới sát 12 giờ thì bàn khá kín.' },
  { restaurantId: 'hanoi-hong-dong', alias: 'Ngọc', dish: 'Bánh xèo', price: 50000, rating: 4,
    liked: 'Bánh ra nóng, mép giòn. Đi cùng bạn gọi thêm bánh gối thì vừa.' }
].map(row => ({
  id: row.restaurantId === 'hanoi-a15' ? 'campus-example-a15' : 'campus-example-' + row.restaurantId,
  date: '2025-11-18',
  example: true,
  ...row
}));

export const seedReviews = [haiYenExampleReview, ...campusExampleReviews, ...demoReviews];
