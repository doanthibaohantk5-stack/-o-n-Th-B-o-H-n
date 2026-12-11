import React from 'react';

export const RulesAndScoringPanel: React.FC = () => {
  return (
    <div className="pixel-panel rounded-xl p-4 space-y-4 text-[#2C1E26]">
      <div>
        <h2 className="font-arcade font-bold text-base text-[#2C1E26]">
          Luật chơi, Tính năng & Logic Điểm số
        </h2>
        <p className="text-xs text-[#6E4939] mt-0.5">
          Hướng dẫn chính thức của Flappy Skills (Phiên bản 3 Mạng)
        </p>
      </div>

      <section className="bg-[#FFFDF2] border-2 border-[#C8BE7A] rounded-lg p-3.5 space-y-2">
        <h3 className="font-arcade font-bold text-sm text-[#543847]">
          01. Các tính năng chính
        </h3>
        <ul className="text-xs leading-relaxed space-y-1.5 text-[#3B2322] list-disc pl-4">
          <li>
            <strong>Bắt buộc đăng nhập Họ và tên:</strong> Người chơi đăng nhập họ tên đầy đủ trước khi bay để hệ thống lưu thành tích cá nhân, bảng xếp hạng và danh sách từ hay sai.
          </li>
          <li>
            <strong>Chế độ chuẩn 3 Mạng:</strong> Mỗi lượt chơi bắt đầu với 3 Tim, đủ thử thách kịch tính như Flappy Bird nhưng vẫn thân thiện cho việc học tập.
          </li>
          <li>
            <strong>Thống kê từ hay sai & Ôn tập thông minh:</strong> Mọi câu trả lời sai đều được ghi nhận để thống kê những bộ thủ bạn hay nhầm nhất sau mỗi ván, đồng thời tự động tăng tần suất xuất hiện để bạn ghi nhớ nhanh hơn.
          </li>
          <li>
            <strong>Bảng bộ thủ & Flashcard ôn tập:</strong> Trước khi bắt đầu chơi có thể xem trực tiếp bảng 25 bộ thủ và luyện lật thẻ <strong>Flashcard</strong> (chọn ôn tất cả 25 bộ hoặc lọc riêng các bộ cần ôn / hay sai).
          </li>
          <li>
            <strong>Chơi lại nhiều lần & Cập nhật bảng xếp hạng:</strong> Bạn có thể bấm Chơi lại không giới hạn; sau mỗi ván kết thúc, điểm kỷ lục, điểm lượt gần nhất, số lượt chơi và tỷ lệ chính xác được cập nhật ngay lên Bảng xếp hạng.
          </li>
        </ul>
      </section>

      <section className="bg-[#FFFDF2] border-2 border-[#C8BE7A] rounded-lg p-3.5 space-y-2">
        <h3 className="font-arcade font-bold text-sm text-[#543847]">
          02. Luật chơi & Điều khiển
        </h3>
        <ul className="text-xs leading-relaxed space-y-1.5 text-[#3B2322] list-disc pl-4">
          <li>
            <strong>Bay & Giữ độ cao:</strong> Chạm vào màn hình điện thoại (hoặc nhấn phím Space / Mũi tên lên) để chim vỗ cánh bay qua khe ống xanh.
          </li>
          <li>
            <strong>Vượt Cổng Bộ Thủ:</strong> Khi bay tới gần ống, game tạm dừng để bạn trả lời câu hỏi trắc nghiệm 4 đáp án A/B/C/D trong 7.5 giây về một trong 25 bộ thủ đầu tiên (từ bộ 1 <em>一 nhất</em> đến bộ 25 <em>卜 bốc</em>).
          </li>
          <li>
            <strong>Mất tim & Phục hồi:</strong> Trả lời sai, hết giờ hoặc va chạm vào ống/mặt đất sẽ trừ 1 Tim kèm 1.4 giây bất tử nhấp nháy để kịp lấy lại thăng bằng. Hết cả 3 Tim ván chơi kết thúc.
          </li>
        </ul>
      </section>

      <section className="bg-[#FFFDF2] border-2 border-[#C8BE7A] rounded-lg p-3.5 space-y-2">
        <h3 className="font-arcade font-bold text-sm text-[#543847]">
          03. Logic tính điểm & Thành thạo
        </h3>
        <div className="text-xs space-y-1.5 text-[#3B2322] tabular-nums">
          <div className="flex items-center justify-between py-1 border-b border-[#DED895]">
            <span>Trả lời đúng câu hỏi cổng</span>
            <span className="font-bold text-[#15803D]">+15 điểm gốc</span>
          </div>
          <div className="flex items-center justify-between py-1 border-b border-[#DED895]">
            <span>Thưởng chuỗi đúng liên tiếp (Combo)</span>
            <span className="font-bold text-[#D97706]">+3 × (Chuỗi - 1) (tối đa +15)</span>
          </div>
          <div className="flex items-center justify-between py-1 border-b border-[#DED895]">
            <span>Thưởng phản xạ nhanh (&gt;50% thời gian)</span>
            <span className="font-bold text-[#0369A1]">+5 điểm</span>
          </div>
          <div className="flex items-center justify-between py-1 border-b border-[#DED895]">
            <span>Bay qua khe ống an toàn sau khi mở cổng</span>
            <span className="font-bold text-[#15803D]">+10 điểm / ống</span>
          </div>
          <div className="flex items-center justify-between py-1">
            <span>Điều kiện Thành thạo 1 bộ thủ</span>
            <span className="font-bold text-[#543847]">Đúng ≥ 3 lần & Tỉ lệ ≥ 75%</span>
          </div>
        </div>
      </section>
    </div>
  );
};
