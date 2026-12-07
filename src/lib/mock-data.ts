import { INDUSTRY_PRESETS } from './industryPresets';
import type {
  BuyerPersona,
  CallFeedItem,
  Deal,
  ObjectionStat,
  PersonaPreset,
  RoleplayRecord,
  TeamRep,
  WeeklyStat,
} from './types';

export const INITIAL_DEALS: Deal[] = [
  {
    id: 'deal-01',
    company: 'บริษัท สยามโลจิสติกส์ กรุ๊ป จำกัด',
    contactName: 'คุณกิตติพงษ์ วัฒนา',
    contactRole: 'VP of Operations',
    phone: '081-452-8890',
    email: 'kittipong@siamlogistics.co.th',
    temp: 'hot',
    stage: 'negotiation',
    value: 480000,
    owner: 'นัท (AE)',
    lastContactDate: '2026-12-03',
    nextFollowUpDate: '2026-12-05',
    isOverdue: true,
    source: 'LinkedIn Inbound',
    painPoints: [
      'ทีมขาย 18 คนบันทึกข้อมูลใน Excel กระจัดกระจาย',
      'ผู้บริหารไม่เห็น Pipeline Real-time ก่อนประชุมวันจันทร์',
    ],
    objection: 'กังวลเรื่องเวลาในการ Migrate ข้อมูลและทีมหน้างานไม่ยอมใช้',
    preMeetingBrief:
      'ลูกค้าผ่านรอบ Demo แล้ว ชอบหน้า Executive Dashboard แต่ติดเรื่อง Adoption ของทีมเซลส์ภาคสนาม แนะนำเสนอแผน Onboarding 14 วันแบบประกบคู่',
    nextBestActions: {
      formal:
        'เรียนคุณกิตติพงษ์ ขอส่งแผน Onboarding 14 วันพร้อม Case Study กลุ่มขนส่งที่ทีมงานใช้งานจริงได้ 100% ภายในสัปดาห์แรกครับ',
      friendly:
        'สวัสดีครับคุณกิตติพงษ์ เอาแผนดูแลทีม 14 วันแรกมาฝากครับ รอบนี้มีทีม Support ช่วยนำเข้าข้อมูลให้ฟรี ไม่รบกวนเวลาหน้างานแน่นอนครับ',
      direct:
        'คุณกิตติพงษ์ครับ หากเริ่ม Migrate วันจันทร์นี้ ทีมจะได้ใช้ Dashboard ทันปิดงบสิ้นเดือน เสนอ Kick-off รอบบ่ายพรุ่งนี้ดีไหมครับ',
    },
    rebuttal:
      'เข้าใจเลยครับว่าทีมภาคสนามงานยุ่ง เราจึงออกแบบระบบให้บันทึกผ่านเสียง 15 วินาทีหลังวางสาย และมีทีม Customer Success ช่วยโอน Excel เดิมให้ทั้งหมดใน 48 ชม.',
    notes: 'นัดเซ็นสัญญาภายในสัปดาห์หน้าหากเคลียร์เงื่อนไข SLA สำเร็จ',
    bant: { budget: true, authority: true, need: true, timeline: true },
    createdAt: '2026-11-18T09:00:00.000Z',
    updatedAt: '2026-12-03T10:30:00.000Z',
    activities: [
      {
        id: 'act-seed-01',
        at: '2026-12-03T10:30:00.000Z',
        kind: 'followup',
        text: 'ทบทวนแผน Onboarding 14 วัน และส่งเอกสาร SLA ให้ฝ่ายปฏิบัติการ',
      },
    ],
  },
  {
    id: 'deal-02',
    company: 'ออราเคิล เอสเธติก คลินิก (สาขาทองหล่อ)',
    contactName: 'พญ.ณัฐธิดา สุขเจริญ',
    contactRole: 'Medical Director & Owner',
    phone: '089-771-2340',
    email: 'dr.nat@oracleclinic.th',
    temp: 'hot',
    stage: 'proposal',
    value: 320000,
    owner: 'แพรว (Clinic)',
    lastContactDate: '2026-12-04',
    nextFollowUpDate: '2026-12-06',
    isOverdue: false,
    source: 'Facebook Ads',
    painPoints: [
      'แอดมินตอบแชทช้าช่วง 19.00–22.00 น. ทำให้หลุดเคสศัลยกรรม',
      'ตามนัด Follow-up ลูกค้าเก่าไม่ทัน เสียโอกาส Re-visit',
    ],
    objection: 'ราคาแพ็กเกจรายปีสูงกว่าเครื่องมือแชทเดิมที่ใช้อยู่',
    preMeetingBrief:
      'คุณหมอให้ความสำคัญกับ ROI ต่อเคสที่ปิดได้ (Ticket เฉลี่ย 45,000 บาท) เน้นเทียบว่าปิดเพิ่มเพียง 1 เคสต่อเดือนก็คุ้มค่าซอฟต์แวร์ทั้งปีแล้ว',
    nextBestActions: {
      formal:
        'เรียนคุณหมอณัฐธิดา แพรวสรุปตารางคำนวณ ROI เทียบต้นทุนต่อเคสและอัตราการลดเคสหลุดช่วงนอกเวลาทำการแนบมาให้พิจารณาค่ะ',
      friendly:
        'สวัสดีค่ะคุณหมอ แพรวทำตารางเทียบความคุ้มค่าแบบเข้าใจง่ายมาให้ดูค่ะ ปิดเคสเพิ่มแค่เดือนละ 1 เคสก็คืนทุนทั้งระบบแล้วค่ะ',
      direct:
        'คุณหมอคะ โปรแกรมลดเคสหลุดช่วงค่ำพร้อมใช้งานทันทีภายใน 3 วัน หากยืนยันแพ็กเกจวันนี้ แพรวล็อกสิทธิ์แถม AI Voice Follow-up ให้ 3 เดือนค่ะ',
    },
    rebuttal:
      'ค่าบริการเฉลี่ยวันละประมาณ 870 บาท เทียบกับมูลค่าเคสเฉลี่ยของคลินิกที่ 45,000 บาท ระบบช่วยกู้เคสตกหล่นเพียงเดือนละ 1 รายก็สร้างกำไรสุทธิเพิ่มกว่า 4 เท่าแล้วค่ะ',
    bant: { budget: true, authority: true, need: true, timeline: false },
    createdAt: '2026-11-24T09:00:00.000Z',
    updatedAt: '2026-12-04T11:15:00.000Z',
    activities: [
      {
        id: 'act-seed-02',
        at: '2026-12-04T11:15:00.000Z',
        kind: 'note',
        text: 'ส่งตารางเทียบ ROI ต่อเคสให้คุณหมอพิจารณาหลังเลิกคลินิก',
      },
    ],
  },
  {
    id: 'deal-03',
    company: 'บริษัท ไทยฟู้ดส์ พาร์ทเนอร์ จำกัด',
    contactName: 'คุณวิชัย เกรียงไกร',
    contactRole: 'Managing Director',
    phone: '082-339-1120',
    email: 'wichai@thaifoodspartner.com',
    temp: 'hot',
    stage: 'negotiation',
    value: 650000,
    owner: 'บอส (B2B)',
    lastContactDate: '2026-12-02',
    nextFollowUpDate: '2026-12-05',
    isOverdue: true,
    source: 'Referral',
    painPoints: [
      'ดีล OEM มูลค่าสูงหลุดบ่อยเพราะเซลส์ไม่ส่งใบเสนอราคาตามกำหนด',
      'ต้องรายงานยอดขายแยกตามสายผลิตให้บอร์ดทุกสัปดาห์',
    ],
    objection: 'ฝ่ายจัดซื้อขอเครดิตเทอม 60 วัน และขอลดราคา 15%',
    preMeetingBrief:
      'ผู้มีอำนาจตัดสินใจคือ MD โดยตรง แต่ติดขั้นตอนจัดซื้อ ให้เสนอเงื่อนไขชำระรายปีพร้อมแพ็กเกจ Training ทีมขาย 20 คนแทนการลดราคาตรงๆ',
    nextBestActions: {
      formal:
        'เรียนคุณวิชัย ตามที่ฝ่ายจัดซื้อสอบถามเรื่องเงื่อนไขการชำระเงิน ทางบริษัทขอเสนอเพิ่ม Workshop อบรมทีมขาย 2 วันเต็มแทนการปรับลดราคาครับ',
      friendly:
        'สวัสดีครับคุณวิชัย บอสหาทางออกเรื่องงบให้ลงตัวกับฝ่ายจัดซื้อแล้วครับ โดยเพิ่มโควตา Training ให้ทั้งทีมฟรีเพื่อคุ้มงบ Q1 ครับ',
      direct:
        'คุณวิชัยครับ เราอนุมัติเครดิตเทอม 45 วันพร้อมแถมสิทธิ์ Admin 3 ที่นั่ง หากเซ็น PO ภายในวันศุกร์นี้ ทีมจะขึ้นระบบให้ทันทีครับ',
    },
    rebuttal:
      'นโยบายบริษัทไม่สามารถลดราคา 15% ได้เนื่องจากรวมค่า Dedicated Support แล้ว แต่เราสามารถอนุมัติเครดิตเทอม 45 วันและแถม Custom Report สำหรับบอร์ดมูลค่า 80,000 บาทให้ฟรีครับ',
    bant: { budget: true, authority: true, need: true, timeline: true },
    discountPct: 5,
    floorValue: 560000,
    createdAt: '2026-11-15T09:00:00.000Z',
    updatedAt: '2026-12-02T14:00:00.000Z',
    activities: [
      {
        id: 'act-seed-03',
        at: '2026-12-02T14:00:00.000Z',
        kind: 'stage_change',
        text: 'เข้าสู่ขั้นเจรจาเงื่อนไขจัดซื้อ เสนอแถม Workshop 2 วันแทนส่วนลด 15%',
      },
    ],
  },
  {
    id: 'deal-04',
    company: 'บริษัท เน็กซ์เจน ออโต้พาร์ท จำกัด',
    contactName: 'คุณสุภาพร มณีรัตน์',
    contactRole: 'Head of Sales',
    phone: '086-904-5532',
    email: 'supaporn@nextgenauto.co.th',
    temp: 'warm',
    stage: 'discovery',
    value: 240000,
    owner: 'นัท (AE)',
    lastContactDate: '2026-12-01',
    nextFollowUpDate: '2026-12-06',
    isOverdue: false,
    source: 'LINE OA',
    painPoints: [
      'เซลส์ลาออกแล้วประวัติการคุยกับดีลเลอร์หายไปกับแชทส่วนตัว',
      'อยากได้ระบบ Role-play ฝึกพนักงานใหม่ก่อนออกตลาด',
    ],
    objection: 'ขอดูงบประมาณไตรมาสหน้าก่อน ยังไม่รีบตัดสินใจเดือนนี้',
    preMeetingBrief:
      'กำลังขยายทีมขายเพิ่ม 6 คนใน Q1 เหมาะกับการนัด Demo ฟีเจอร์ Role-Play Studio เพื่อใช้เป็นเครื่องมือคัดกรองและฝึกเซลส์ใหม่',
    nextBestActions: {
      formal:
        'เรียนคุณสุภาพร ขอนัดสาธิตระบบ Role-Play Studio 20 นาที เพื่อให้ทีม HR และหัวหน้าทีมขายใช้ประเมินพนักงานใหม่ช่วงต้นปีครับ',
      friendly:
        'สวัสดีครับคุณสุภาพร นัทส่งคลิปตัวอย่างตอนใช้ AI ฝึกเซลส์ใหม่รับมือข้อโต้แย้งมาให้ลองดูครับ เผื่อใช้เตรียมแผน Q1',
      direct:
        'คุณสุภาพรครับ ล็อกรอบ Sandbox ให้ทีมขายทดลองฝึกจริง 7 วันโดยไม่มีค่าใช้จ่ายดีไหมครับ จะได้มีตัวเลขไปของบ Q1',
    },
    rebuttal:
      'สามารถเริ่มเตรียมข้อมูลและทดลองระบบช่วงปลายปีนี้ได้เลยครับ เพื่อให้งบ Q1 อนุมัติปุ๊บ ทีมใหม่ที่รับเข้ามา 6 คนพร้อมใช้งานตั้งแต่วันแรก',
    bant: { budget: false, authority: true, need: true, timeline: false },
    createdAt: '2026-11-26T09:00:00.000Z',
    updatedAt: '2026-12-01T15:20:00.000Z',
    activities: [],
  },
  {
    id: 'deal-05',
    company: 'บิวตี้ เวลเนส เซ็นเตอร์ เชียงใหม่',
    contactName: 'คุณปิยะนุช ใจดี',
    contactRole: 'Clinic Manager',
    phone: '091-228-4410',
    email: 'piyanuch@beautywellnesscm.com',
    temp: 'warm',
    stage: 'proposal',
    value: 185000,
    owner: 'แพรว (Clinic)',
    lastContactDate: '2026-11-30',
    nextFollowUpDate: '2026-12-04',
    isOverdue: true,
    source: 'Facebook Ads',
    painPoints: [
      'มี 2 สาขา แต่ข้อมูลลูกค้าแยกกัน ทำให้ยิงโปรโมชั่นซ้ำซ้อน',
      'ต้องการ Export รายชื่อลูกค้า Warm/Cold ส่งให้ทีมยิงแอด Retargeting',
    ],
    objection: 'กลัวทีมแอดมินที่เชียงใหม่ใช้งานยากเพราะไม่ถนัดเทคโนโลยี',
    preMeetingBrief:
      'เน้นโชว์ปุ่ม Export CSV ส่งให้ทีม Marketing ใน 1 คลิก และระบบแจ้งเตือนภาษาไทยที่แอดมินอ่านแล้วกดทำตามได้ทันที',
    nextBestActions: {
      formal:
        'เรียนคุณปิยะนุช แพรวขออนุญาตติดตามผลใบเสนอราคาและส่งคู่มือการใช้งานฉบับย่อสำหรับแอดมินสาขาเชียงใหม่ให้ตรวจสอบค่ะ',
      friendly:
        'สวัสดีค่ะคุณปิยะนุช แอดมินลองกดเล่นหน้า Demo แล้วเป็นอย่างไรบ้างคะ ถ้าติดตรงไหนแพรวทักไลน์สอน 10 นาทีได้เลยค่ะ',
      direct:
        'คุณปิยะนุชคะ วันนี้เป็นวันสุดท้ายของแพ็กเกจ Multi-Branch ราคาพิเศษ หากต้องการล็อกเรทเดิมแจ้งแพรวได้เลยนะคะ',
    },
    rebuttal:
      'หน้าจอทั้งหมดออกแบบเป็นภาษาไทย 100% พร้อมปุ่ม "?" อธิบายทุกขั้นตอน แอดมินที่ใช้ LINE เป็นก็สามารถใช้งานได้คล่องภายใน 15 นาทีค่ะ',
    bant: { budget: true, authority: false, need: true, timeline: true },
    createdAt: '2026-11-20T09:00:00.000Z',
    updatedAt: '2026-11-28T10:00:00.000Z',
    activities: [],
  },
  {
    id: 'deal-06',
    company: 'บริษัท กรีนเทค โซลาร์ เอ็นจิเนียริ่ง จำกัด',
    contactName: 'คุณธนากร ปรีชา',
    contactRole: 'Commercial Director',
    phone: '084-612-7789',
    email: 'thanakorn@greentechsolar.co.th',
    temp: 'warm',
    stage: 'discovery',
    value: 410000,
    owner: 'บอส (B2B)',
    lastContactDate: '2026-12-03',
    nextFollowUpDate: '2026-12-08',
    isOverdue: false,
    source: 'Outbound Cold Call',
    painPoints: [
      'รอบการขาย B2B Solar ยาว 3–6 เดือน ต้องติดตามหลาย Touchpoint',
      'ไม่มีระบบบันทึกสรุปการประชุม MoM หลังเข้าพบผู้บริหารโรงงาน',
    ],
    objection: 'เคยใช้ CRM ต่างประเทศแล้วไม่เวิร์ก เพราะกรอกข้อมูลนานเกินไป',
    preMeetingBrief:
      'จุดขายสำคัญคือ Record → MoM → Auto-CRM ที่อัดเสียงหลังประชุมแล้วแปลงเป็นสรุปการประชุมและอัปเดตดีลอัตโนมัติ',
    nextBestActions: {
      formal:
        'เรียนคุณธนากร ขอส่งตัวอย่างรายงาน MoM ที่ถอดจากเสียงประชุมจริง 15 วินาที พร้อมอัปเดตลง Pipeline อัตโนมัติครับ',
      friendly:
        'สวัสดีครับคุณธนากร เห็นบ่นว่า CRM เดิมกรอกยาก เลยส่งตัวอย่างระบบอัดเสียงแล้วลงข้อมูลให้อัตโนมัติมาให้ลองชมครับ',
      direct:
        'คุณธนากรครับ ขอเวลา 15 นาทีวันพุธนี้ ทดสอบอัดเสียงประชุมจริงของทีม Solar แล้วดูผลลัพธ์ทันทีเลยดีไหมครับ',
    },
    rebuttal:
      'ต่างจาก CRM ทั่วไปตรงที่เซลส์ไม่ต้องมานั่งพิมพ์ทีละช่อง แค่กดอัดเสียงสรุปหลังจบสาย ระบบจะสร้าง MoM และอัปเดตสถานะดีลให้เสร็จในคลิกเดียวครับ',
    bant: { budget: false, authority: true, need: true, timeline: true },
    createdAt: '2026-11-29T09:00:00.000Z',
    updatedAt: '2026-12-03T16:10:00.000Z',
    activities: [],
  },
  {
    id: 'deal-07',
    company: 'บริษัท เอ็มเค เทรดดิ้ง แอนด์ ซัพพลาย จำกัด',
    contactName: 'คุณสมชาย รุ่งเรือง',
    contactRole: 'Purchasing Manager',
    phone: '085-119-6043',
    email: 'somchai@mktrading.co.th',
    temp: 'cold',
    stage: 'new',
    value: 150000,
    owner: 'มิน (SDR)',
    lastContactDate: '2026-11-22',
    nextFollowUpDate: '2026-12-05',
    isOverdue: true,
    source: 'Cold Call',
    painPoints: [
      'ยังใช้สมุดจดและไลน์กลุ่มในการตามใบเสนอราคา',
    ],
    objection: 'ยังไม่เห็นความจำเป็น คิดว่าทีมเล็ก 5 คนคุยกันในไลน์ก็พอ',
    preMeetingBrief:
      'ลูกค้ารู้สึกว่าองค์กรยังเล็ก ไม่ต้องใช้ระบบ ให้เปิดประเด็นเรื่อง "มูลค่าดีลที่ตกหล่นจากแชทที่เลื่อนหาย" แทนการขายซอฟต์แวร์',
    nextBestActions: {
      formal:
        'เรียนคุณสมชาย ขออนุญาตส่ง Checklist 5 สัญญาณที่ทำให้ธุรกิจขนาดกลางเสียลูกค้าเก่าโดยไม่รู้ตัว เพื่อเป็นข้อมูลอ้างอิงครับ',
      friendly:
        'สวัสดีครับคุณสมชาย มินเอาบทความสั้นๆ เรื่องการจัดการลูกค้าไม่ให้ตกหล่นในไลน์กลุ่มมาฝากครับ อ่านจบใน 2 นาทีเลย',
      direct:
        'คุณสมชายครับ หากอยากทราบว่าเดือนที่ผ่านมาทีมมีใบเสนอราคาที่ยังไม่ได้ตามกี่ใบ ทักมาให้มินช่วยเช็กให้ฟรีได้เลยครับ',
    },
    rebuttal:
      'ทีมเล็ก 5 คนยิ่งต้องระวังครับ เพราะหากคนใดคนหนึ่งติดงานหรือลางาน ดีลมูลค่าหลักแสนที่ค้างในไลน์ส่วนตัวจะไม่มีใครตามต่อได้ทัน',
    bant: { budget: false, authority: true, need: false, timeline: false },
    createdAt: '2026-11-20T09:00:00.000Z',
    updatedAt: '2026-11-21T09:00:00.000Z',
    activities: [],
  },
  {
    id: 'deal-08',
    company: 'บริษัท วีระชัย แพ็คเกจจิ้ง จำกัด',
    contactName: 'คุณอรุณี ทัศนัย',
    contactRole: 'Operations Coordinator',
    phone: '088-540-9211',
    email: 'arunee@weerachaipack.com',
    temp: 'cold',
    stage: 'new',
    value: 120000,
    owner: 'มิน (SDR)',
    lastContactDate: '2026-11-25',
    nextFollowUpDate: '2026-12-10',
    isOverdue: false,
    source: 'Webinar',
    painPoints: [
      'ผู้บริหารเพิ่งเริ่มสนใจ Digital Transformation แต่ยังไม่มีเจ้าภาพดูแล',
    ],
    objection: 'ขอรับข้อมูลไว้ก่อน ยังไม่มีแผนจัดซื้อในปีนี้',
    preMeetingBrief:
      'Nurture แบบไม่เร่งรัด ส่งข้อมูลให้เป็นระยะ และ Export เข้ากลุ่ม MKT Retargeting เพื่อรอจังหวะงบประมาณปีหน้า',
    nextBestActions: {
      formal:
        'เรียนคุณอรุณี ขอบพระคุณที่ร่วมงานสัมมนาออนไลน์ มินขอส่งสไลด์สรุปแนวทางวางระบบขายสำหรับโรงงานบรรจุภัณฑ์ให้เก็บไว้อ้างอิงครับ',
      friendly:
        'สวัสดีครับคุณอรุณี ส่งสไลด์งานสัมมนาวันก่อนมาให้ครับ ถ้าทางผู้บริหารอยากดู Demo ช่วงต้นปีแจ้งมินได้ตลอดเลยนะครับ',
      direct:
        'คุณอรุณีครับ มินขออนุญาตส่งชุดข้อมูล ROI สำหรับผู้บริหารโรงงานให้คุณอรุณีเก็บไว้เสนอในที่ประชุมต้นปีนะครับ',
    },
    rebuttal:
      'ไม่เป็นไรเลยครับ เก็บข้อมูลชุดนี้ไว้เทียบตอนวางแผนปีหน้าได้เลย หากต้องการตัวเลข Benchmark ของกลุ่มโรงงานแจ้งมินส่งเพิ่มให้ได้ครับ',
    bant: { budget: false, authority: false, need: true, timeline: false },
    createdAt: '2026-11-24T09:00:00.000Z',
    updatedAt: '2026-11-25T09:00:00.000Z',
    activities: [],
  },
];

export const WEEKLY_STATS: WeeklyStat[] = [
  { label: 'สัปดาห์ 1', leads: 34, won: 6, followUp: 19, lost: 9, revenue: 1120000 },
  { label: 'สัปดาห์ 2', leads: 42, won: 9, followUp: 24, lost: 9, revenue: 1580000 },
  { label: 'สัปดาห์ 3', leads: 39, won: 11, followUp: 20, lost: 8, revenue: 1890000 },
  { label: 'สัปดาห์ 4', leads: 51, won: 14, followUp: 28, lost: 9, revenue: 2340000 },
];

export const MONTHLY_STATS: WeeklyStat[] = [
  { label: 'ก.ย.', leads: 128, won: 24, followUp: 71, lost: 33, revenue: 4100000 },
  { label: 'ต.ค.', leads: 145, won: 31, followUp: 82, lost: 32, revenue: 5250000 },
  { label: 'พ.ย.', leads: 162, won: 38, followUp: 90, lost: 34, revenue: 6420000 },
  { label: 'ธ.ค.', leads: 166, won: 40, followUp: 91, lost: 35, revenue: 6930000 },
];

export const TEAM_REPS: TeamRep[] = [
  {
    id: 'rep-nat',
    name: 'นัท',
    role: 'AE',
    avatarInitials: 'นัท',
    score: 82,
    status: 'PASS',
    callsCount: 46,
    winRate: 34,
    avgDealValue: 360000,
    topStrength: 'สรุป Discovery และปิด Next Step ชัดเจนทุกสาย',
    coachingFocus: 'รักษามาตรฐานการเจรจาต่อรองโดยไม่ลดราคาเกิน 5%',
    recentObjection: 'กังวลเวลา Migrate ข้อมูล',
  },
  {
    id: 'rep-praew',
    name: 'แพรว',
    role: 'Clinic',
    avatarInitials: 'พร',
    score: 74,
    status: 'NEEDS_DRILL',
    callsCount: 58,
    winRate: 28,
    avgDealValue: 252500,
    topStrength: 'น้ำเสียงเป็นมิตร สร้างความไว้วางใจกับเจ้าของคลินิกได้ดี',
    coachingFocus: 'ฝึกตอบข้อโต้แย้งเรื่องราคาด้วย ROI ต่อเคสให้กระชับขึ้น',
    recentObjection: 'แพ็กเกจรายปีสูงกว่าเครื่องมือเดิม',
  },
  {
    id: 'rep-boss',
    name: 'บอส',
    role: 'B2B',
    avatarInitials: 'บส',
    score: 68,
    status: 'NEEDS_DRILL',
    callsCount: 39,
    winRate: 22,
    avgDealValue: 530000,
    topStrength: 'วิเคราะห์ Pain Point เชิงธุรกิจระดับผู้บริหารได้แม่นยำ',
    coachingFocus: 'ซ้อมรับมือฝ่ายจัดซื้อขอส่วนลดและเครดิตเทอม 60 วัน',
    recentObjection: 'ขอเครดิตเทอม 60 วัน + ลด 15%',
  },
  {
    id: 'rep-min',
    name: 'มิน',
    role: 'SDR',
    avatarInitials: 'มิน',
    score: 61,
    status: 'NEEDS_DRILL',
    callsCount: 84,
    winRate: 15,
    avgDealValue: 135000,
    topStrength: 'ขยันโทร Cold Call และคัดกรอง Lead ปริมาณมากได้สม่ำเสมอ',
    coachingFocus: 'ฝึก Hook เปิดสาย 15 วินาทีแรกไม่ให้ลูกค้าตัดบทเร็ว',
    recentObjection: 'ทีมเล็กคุยกันในไลน์ก็พอแล้ว',
  },
];

// 5 items totaling exactly 100%
export const OBJECTION_HEATMAP: ObjectionStat[] = [
  {
    id: 'obj-price',
    category: 'ราคาสูงกว่างบ / ขอส่วนลด',
    percentage: 34,
    winRateWhenHandled: 62,
    sampleRebuttal: 'เทียบต้นทุนต่อวันกับมูลค่าดีลที่กู้คืนได้เพียง 1 เคสต่อเดือนก็คืนทุนแล้ว',
  },
  {
    id: 'obj-adoption',
    category: 'กลัวทีมหน้างานไม่ยอมใช้ / ยุ่งยาก',
    percentage: 24,
    winRateWhenHandled: 71,
    sampleRebuttal: 'บันทึกหลังสายด้วยเสียง 15 วินาที พร้อมทีม CS ช่วย Migrate ข้อมูลให้ฟรี',
  },
  {
    id: 'obj-timing',
    category: 'ยังไม่รีบ / รอของบไตรมาสหน้า',
    percentage: 18,
    winRateWhenHandled: 48,
    sampleRebuttal: 'เปิด Sandbox ทดลองฟรีก่อน เพื่อนำตัวเลขจริงไปขออนุมัติงบ Q1',
  },
  {
    id: 'obj-existing',
    category: 'ใช้ LINE / Excel เดิมอยู่แล้ว',
    percentage: 14,
    winRateWhenHandled: 55,
    sampleRebuttal: 'แชทและไฟล์ส่วนตัวทำให้ดีลหลุดเมื่อพนักงานลางานหรือลาออก',
  },
  {
    id: 'obj-authority',
    category: 'ต้องรอถามบอร์ด / ฝ่ายจัดซื้อ',
    percentage: 10,
    winRateWhenHandled: 44,
    sampleRebuttal: 'จัดทำ Executive One-Pager สรุป ROI 1 หน้าสำหรับนำเข้าที่ประชุมให้ทันที',
  },
];

export const LIVE_CALL_FEED: CallFeedItem[] = [
  {
    id: 'call-01',
    repName: 'นัท (AE)',
    company: 'บริษัท สยามโลจิสติกส์ กรุ๊ป จำกัด',
    contactName: 'คุณกิตติพงษ์ วัฒนา',
    durationSec: 412,
    timestamp: '10:42 น.',
    temp: 'hot',
    score: 86,
    summary: 'ทบทวนแผน Onboarding 14 วัน ลูกค้าพอใจ SLA การโอนข้อมูลจาก Excel',
    keyObjection: 'กังวลเรื่องเวลา Migrate ข้อมูล',
    momHighlight: 'ยืนยันนัด Kick-off วันจันทร์ หากฝ่าย IT ส่งไฟล์ตัวอย่างครบ',
  },
  {
    id: 'call-02',
    repName: 'แพรว (Clinic)',
    company: 'ออราเคิล เอสเธติก คลินิก',
    contactName: 'พญ.ณัฐธิดา สุขเจริญ',
    durationSec: 328,
    timestamp: '11:15 น.',
    temp: 'hot',
    score: 79,
    summary: 'นำเสนอ ROI กู้เคสตกหล่นช่วง 19.00–22.00 น. คุณหมอสนใจโปรแถม Voice AI',
    keyObjection: 'ราคาสูงกว่าเครื่องมือแชทเดิม',
    momHighlight: 'ส่งตาราง ROI ฉบับย่อให้คุณหมอตรวจเย็นนี้',
  },
  {
    id: 'call-03',
    repName: 'บอส (B2B)',
    company: 'บริษัท ไทยฟู้ดส์ พาร์ทเนอร์ จำกัด',
    contactName: 'คุณวิชัย เกรียงไกร',
    durationSec: 505,
    timestamp: '13:30 น.',
    temp: 'warm',
    score: 69,
    summary: 'เจรจาเงื่อนไขจัดซื้อ ฝ่ายจัดซื้อขอส่วนลด 15% และเครดิตเทอม 60 วัน',
    keyObjection: 'ขอเครดิตเทอม 60 วัน + ลด 15%',
    momHighlight: 'เสนอแถม Training 2 วันและ Custom Report แทนการลดราคา',
  },
  {
    id: 'call-04',
    repName: 'มิน (SDR)',
    company: 'บริษัท เอ็มเค เทรดดิ้ง แอนด์ ซัพพลาย จำกัด',
    contactName: 'คุณสมชาย รุ่งเรือง',
    durationSec: 145,
    timestamp: '14:50 น.',
    temp: 'cold',
    score: 58,
    summary: 'Cold Call เปิดดีลใหม่ ลูกค้ามองว่าทีม 5 คนใช้ LINE กลุ่มเพียงพอแล้ว',
    keyObjection: 'ทีมเล็กใช้ LINE กลุ่มก็พอ',
    momHighlight: 'ส่ง Checklist 5 สัญญาณดีลหลุดในแชทเพื่อ Follow-up สัปดาห์หน้า',
  },
];

export const PERSONA_PRESETS: PersonaPreset[] = INDUSTRY_PRESETS.map((preset) => ({
  id: preset.id,
  label: preset.label,
  subtitle: preset.subtitle,
  persona: preset.persona,
}));

export const BUYER_PERSONAS: BuyerPersona[] = [
  {
    id: 'c_level',
    label: 'C-Level / MD',
    title: 'กรรมการผู้จัดการ / เจ้าของกิจการ',
    traits: 'เวลาน้อย ตัดสินใจเร็ว สนใจภาพรวม ROI การเติบโต และความเสี่ยงขององค์กร',
    focusAreas: ['ผลตอบแทนการลงทุน (ROI)', 'ระยะเวลาคืนทุน', 'ผลลัพธ์ระดับองค์กร'],
    openingLine:
      'ผมมีเวลาคุยประมาณ 5 นาทีครับ สรุปให้ฟังเลยว่าโซลูชันของคุณช่วยเพิ่มยอดปิดการขายให้ทีมผมได้จริงแค่ไหน',
  },
  {
    id: 'manager',
    label: 'Manager / VP',
    title: 'หัวหน้าทีมขาย / ผู้อำนวยการฝ่าย',
    traits: 'โฟกัสปัญหาหน้างานของลูกทีม การ Coaching และความง่ายในการใช้งานจริง',
    focusAreas: ['Workflow ทีมขาย', 'การลดงานเอกสาร', 'การติดตาม KPI รายสัปดาห์'],
    openingLine:
      'ตอนนี้ทีมผมมี 15 คน ปัญหาคือทุกคนบ่นว่ากรอกข้อมูลนาน ของคุณช่วยลดภาระตรงนี้ยังไงบ้างครับ',
  },
  {
    id: 'procurement',
    label: 'จัดซื้อ',
    title: 'ผู้จัดการฝ่ายจัดซื้อ / Procurement',
    traits: 'ละเอียดเรื่องราคา เงื่อนไขสัญญา เครดิตเทอม และการเปรียบเทียบคู่แข่ง 3 เจ้า',
    focusAreas: ['ส่วนลดและเงื่อนไขชำระเงิน', 'SLA และค่าใช้จ่ายแฝง', 'การเทียบสเปก'],
    openingLine:
      'เราได้รับใบเสนอราคาจากอีก 2 เจ้าที่ถูกกว่าประมาณ 15% ทางคุณมีเงื่อนไขหรือส่วนลดเพิ่มเติมไหมคะ',
  },
  {
    id: 'staff',
    label: 'Staff / Admin',
    title: 'พนักงานขาย / แอดมินหน้างาน',
    traits: 'กังวลเรื่องความยุ่งยาก กลัวโดนจับผิด และกลัวเพิ่มภาระงานประจำวัน',
    focusAreas: ['ความง่ายของหน้าจอ', 'การเชื่อมต่อ LINE/มือถือ', 'เวลาที่ต้องใช้ต่อวัน'],
    openingLine:
      'ปกติหนูต้องตอบแชทลูกค้าวันละร้อยกว่าคน ถ้าต้องมานั่งคีย์ข้อมูลเพิ่มอีกกลัวจะทำไม่ทันค่ะ',
  },
];

export const INITIAL_ROLEPLAY_HISTORY: RoleplayRecord[] = [
  {
    id: 'rp-seed-nat-1',
    at: '2026-12-01T09:30:00.000Z',
    userId: 'rep-nat',
    industryId: 'b2b-saas',
    score: 78,
    durationSec: 210,
    objectionsHandled: 2,
  },
  {
    id: 'rp-seed-nat-2',
    at: '2026-12-03T10:15:00.000Z',
    userId: 'rep-nat',
    industryId: 'b2b-saas',
    score: 82,
    durationSec: 235,
    objectionsHandled: 3,
  },
  {
    id: 'rp-seed-nat-3',
    at: '2026-12-05T11:00:00.000Z',
    userId: 'rep-nat',
    industryId: 'b2b-saas',
    score: 86,
    durationSec: 198,
    objectionsHandled: 3,
  },
  {
    id: 'rp-seed-praew-1',
    at: '2026-12-02T14:00:00.000Z',
    userId: 'rep-praew',
    industryId: 'b2b-saas',
    score: 71,
    durationSec: 245,
    objectionsHandled: 2,
  },
  {
    id: 'rp-seed-praew-2',
    at: '2026-12-05T15:30:00.000Z',
    userId: 'rep-praew',
    industryId: 'b2b-saas',
    score: 76,
    durationSec: 220,
    objectionsHandled: 2,
  },
  {
    id: 'rp-seed-boss-1',
    at: '2026-12-02T16:10:00.000Z',
    userId: 'rep-boss',
    industryId: 'b2b-saas',
    score: 65,
    durationSec: 290,
    objectionsHandled: 1,
  },
  {
    id: 'rp-seed-boss-2',
    at: '2026-12-06T09:45:00.000Z',
    userId: 'rep-boss',
    industryId: 'b2b-saas',
    score: 70,
    durationSec: 260,
    objectionsHandled: 2,
  },
  {
    id: 'rp-seed-min-1',
    at: '2026-12-01T13:20:00.000Z',
    userId: 'rep-min',
    industryId: 'b2b-saas',
    score: 58,
    durationSec: 180,
    objectionsHandled: 1,
  },
  {
    id: 'rp-seed-min-2',
    at: '2026-12-04T13:45:00.000Z',
    userId: 'rep-min',
    industryId: 'b2b-saas',
    score: 63,
    durationSec: 195,
    objectionsHandled: 2,
  },
];
