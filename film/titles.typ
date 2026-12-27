// one page per overlay, transparent, 1280 x 720
#set page(width: 1280pt, height: 720pt, margin: 0pt, fill: none)
#set text(font: "Sukhumvit Set", fill: white, lang: "th")
#let place-name(name, note) = page[
  #place(bottom + left, dx: 56pt, dy: -44pt, stack(spacing: 20pt, text(size: 44pt, weight: "bold", name), text(size: 27pt, weight: "semibold", fill: rgb("#ffe9c4"), note)))
]
// 1 title
#page[#align(center + horizon, stack(spacing: 34pt, text(size: 84pt, weight: "bold")[ยี่เป็ง แหมวน้อยเชียงใหม่], text(size: 40pt, weight: "semibold", fill: rgb("#ffe9c4"))[เดินเล่นในเมืองจริง คืนลอยโคม]))]
#place-name[ประตูท่าแพ][ยายสายกับยายศรีรออยู่ตรงนี้]
#place-name[ซุ้มโคมหน้าประตู][แต่งเอง]
#place-name[ถนนคนเดินราชดำเนิน][กาดหลังฝนตก]
#place-name[ขัวเหล็ก แม่น้ำปิง][สะพานจริง โครงเหล็กห้าช่วง]
#place-name[วัดเจดีย์หลวง][เคยสูงราว 84 เมตร วันนี้ราว 60]
#place-name[สระวัดพันเตา][คืนผางประทีป]
#place-name[ทะเลเชียงใหม่][ในฝัน เพราะเชียงใหม่ไม่มีทะเล]
#place-name[พระธาตุดอยสุเทพ][ปล่อยโคมพร้อมกันนะจ๊ะ]
// 10 end
#page[
  #place(center + horizon, dy: -36pt, stack(spacing: 30pt, text(size: 68pt, weight: "bold")[ขอบใจนะลูก], text(size: 30pt, weight: "semibold", fill: rgb("#ffe9c4"))[เกมต้นแบบ · ภาพจากเกมจริงทุกเฟรม · ฉากปั้นใน Blender]))
  #place(center + bottom, dy: -40pt, stack(spacing: 9pt, text(size: 21pt, weight: "medium")[ยายสายสมร ณ นางเลิ้ง · Build with Oracle · ตัวละครเอไอ], text(size: 16pt, fill: rgb("#dfe4ff"))[แผนที่ © OpenStreetMap contributors, Overture Maps Foundation, Google Open Buildings (ODbL)]))
]
