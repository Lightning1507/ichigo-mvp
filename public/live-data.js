import { campusWalking } from './campus-walk.js';
import { moreCampusRestaurants, momoAlbum, momoAlbum2 } from './campus-venues.js';

export const campusBounds = [[20.9965, 105.8348], [21.013, 105.854]];

const campusSource = 'https://users.soict.hust.edu.vn/linhdt/drl/STSV.pdf#page=129';
const mapPoint = id => ({ ...campusWalking.points[id], verified: true });

export const livePlaces = [
  { id: 'C1', name: 'Nhà C1', access: 'Lối chính phía quảng trường C1' },
  { id: 'D3', name: 'Giảng đường D3', access: 'Lối phía đông nhà D3' },
  { id: 'D9', name: 'Giảng đường D9', access: 'Điểm tiếp cận phía đường nội bộ' },
  { id: 'B1', name: 'Nhà B1', access: 'Lối chính nhà B1' }
].map(place => ({ ...place, source: campusSource, map: mapPoint(place.id) }));

export const liveRestaurants = [
  {
    id: 'hanoi-hai-yen', name: 'Căng tin D2A · Hải Yến', area: 'Tầng 3, nhà D2A, Đại học Bách khoa Hà Nội',
    source: 'https://hust.edu.vn/vi/news/hoat-dong-chung/khai-truong-nha-an-phuc-vu-can-bo-89553.html',
    image: 'https://hust.edu.vn/uploads/sys/news/2016/09/201699-nha-an-can-bo-1.90473.4413.jpg', wait: 8, dish: 'Cơm suất'
  },
  {
    id: 'hanoi-a15', name: 'Nhà ăn sinh viên A1-5', area: 'Nhà A15, 15 Tạ Quang Bửu',
    source: 'https://hust.edu.vn/uploads/sys/quality-assurance/2019/04/ee-9-5-4-images-of-d2a-cafeteria.399978.17532.pdf#page=3',
    image: 'https://unireview.github.io/university/bach_khoa/img/bach_khoa_canteen/bach_khoa_a1_5.jpg',
    imageSource: 'https://unireview.github.io/university/bach_khoa/bach_khoa_canteen.html', wait: 8, dish: 'Cơm suất'
  },
  {
    id: 'hanoi-kombo', name: 'Cơm niêu KOMBO', area: '46 Trần Đại Nghĩa',
    source: 'https://kombo.vn/danh-sach-cua-hang/com-nieu-singapore-kombo-46-tran-dai-nghia',
    image: 'https://kombo.vn/medias/2022/09/Com-nieu-bo-sot-tieu-den-1-510x510.jpg',
    imageSource: 'https://kombo.vn/thuc-don', imageAlt: 'Cơm niêu bò sốt tiêu đen trong thực đơn KOMBO',
    wait: 12, dish: 'Cơm niêu'
  },
  {
    id: 'hanoi-lotteria', name: 'Lotteria Lê Thanh Nghị', area: '138 Lê Thanh Nghị',
    source: 'https://www.lotteria.vn/danh-sach-so-dien-thoai-cua-hang-LOTTERIA',
    image: 'https://toplist.vn/images/800px/lotteria-945859.jpg',
    imageSource: 'https://toplist.vn/top-list/quan-an-ngon-nhat-pho-le-thanh-nghi-hai-ba-trung-ha-noi-15481.htm', wait: 10, dish: 'Gà rán'
  },
  {
    id: 'hanoi-popeyes', name: 'Popeyes Lê Thanh Nghị', area: '104 Lê Thanh Nghị',
    source: 'https://places.vn/dia-diem/popeyes-104-pho-le-thanh-nghi-phuong-bach-mai-ha-noi',
    image: 'https://toplist.vn/images/800px/popeyes-le-thanh-nghi-1121009.jpg',
    imageSource: 'https://toplist.vn/top-list/quan-an-ngon-nhat-pho-le-thanh-nghi-hai-ba-trung-ha-noi-15481.htm', wait: 10, dish: 'Gà rán'
  },
  {
    id: 'hanoi-xoi-yen', name: 'Xôi Yến Bách Khoa', area: '106 ngõ 48 Tạ Quang Bửu',
    source: 'https://www.momo.vn/page/1031940', image: momoAlbum2 + '6735d638-372d-4beb-b0f7-e3840f0a5422j41v76pc.jpg',
    wait: 7, dish: 'Xôi', typicalPrice: 40000
  },
  {
    id: 'hanoi-phu-cuong', name: 'Bánh Tráng Phú Cường', area: '340 Bà Triệu',
    source: 'https://banhtrangphucuong.vn/',
    image: 'https://banhtrangphucuong.vn/wp-content/uploads/2023/12/Banh-trang-phu-cuong-340-ba-trieu-3-ban-an-ngoai-troi.jpg',
    wait: 12, dish: 'Bánh tráng cuốn thịt heo'
  },
  {
    id: 'hanoi-dung-hanh', name: 'Bánh mì giò chả Dũng Hạnh', area: '20 Lê Đại Hành',
    source: 'https://www.momo.vn/page/9835368', image: momoAlbum + '6ab5a722-781e-4c7d-8d35-252003dd14dbjv1g4d_a.jpg',
    wait: 7, dish: 'Bánh mì giò chả', typicalPrice: 25000
  },
  {
    id: 'hanoi-chuc-thuy', name: 'Bún ốc Chúc Thúy', area: '169 Mai Hắc Đế',
    source: 'https://www.foody.vn/ha-noi/chuc-thuy-bun-rieu-oc', wait: 8, dish: 'Bún ốc'
  },
  ...moreCampusRestaurants
].map(restaurant => ({
  ...restaurant, map: mapPoint(restaurant.id), price: null,
  menu: [{ dish: restaurant.dish, price: null }]
}));

export function walkingLeg(from, to) {
  if (from === to && campusWalking.points[from]) return { seconds: 0, meters: 0, minutes: 0 };
  const row = campusWalking.routes[from]?.[to];
  if (!Array.isArray(row)) return null;
  const [seconds, meters] = row;
  return { seconds, meters, minutes: Math.ceil(seconds / 60) };
}
