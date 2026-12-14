'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Layers,
  Lightbulb,
  Lock,
  MousePointerClick,
  Play,
  Printer,
  ShieldCheck,
  Users,
  X,
  ZoomIn,
} from 'lucide-react';

type RoleFilter = 'all' | 'rep' | 'manager';

interface ActionPin {
  pin: number;
  x: number;
  y: number;
  label: string;
  doWhat: string;
  whenToUse: string;
  outcome: string;
}

interface GuideStep {
  id: string;
  stepNumber: string;
  quickLabel: string;
  agentBadge: string;
  title: string;
  subtitle: string;
  route: string;
  browserUrl: string;
  routeLabel: string;
  image: string;
  downloadName: string;
  roles: Exclude<RoleFilter, 'all'>[];
  flow: {
    from: string;
    here: string;
    next: string;
  };
  actions: [ActionPin, ActionPin, ActionPin, ActionPin];
  proTip: string;
}

const GUIDE_STEPS: GuideStep[] = [
  {
    id: 'step-01',
    stepNumber: 'STEP 01',
    quickLabel: 'A1',
    agentBadge: 'A1 · COMMAND',
    title: 'Dashboard พัฒนาเซลล์ (A1)',
    subtitle: 'ดูสุขภาพทีมขายทั้งบริษัทใน 10 วินาที พร้อมเจาะลึกจุดโค้ชรายบุคคล',
    route: '/',
    browserUrl: 'app.sale-aiteammate.com/',
    routeLabel: 'หน้า Dashboard พัฒนาเซลล์ (A1)',
    image: '/manual/screens/01_dashboard.png',
    downloadName: '01-a1-dashboard.png',
    roles: ['manager'],
    flow: {
      from: 'เปิดแอปทุกเช้า / ก่อนประชุมทีม',
      here: 'เช็กคะแนนทีม · Pipeline · รายบุคคล',
      next: 'กดไปอัดเสียง A4 หรือส่งต่อแผนโค้ช A8',
    },
    actions: [
      {
        pin: 1,
        x: 54,
        y: 18,
        label: 'ปุ่ม "บันทึกประชุม (Hub)" และสวิตช์ "แสดง CRM Pipeline (A5 Add-on)"',
        doWhat:
          'กดปุ่มสีน้ำเงิน "บันทึกประชุม (Hub)" เพื่อกระโดดเข้าหน้า A4 (/record) ได้ทันทีหลังคุยกับลูกค้าเสร็จ หรือสลับเปิดสวิตช์ "แสดง CRM Pipeline (A5 Add-on)" กรณีบริษัทไม่ได้ใช้ CRM ภายนอกเพื่อนำการ์ด Pipeline มาแสดงรวมบนหน้าแรก พร้อมดูตัวนับ "บันทึกประชุม A4: 5" เพื่อตรวจยอดคอลล่าสุด',
        whenToUse:
          'ใช้ทุกเช้าเมื่อเปิดระบบ หรือทันทีหลังวางสายและจบประชุมกับลูกค้า เพื่อเข้าไปบันทึกผลใน A4',
        outcome:
          'พาเข้าสู่หน้าบันทึกประชุม A4 (/record) โดยตรง หรือเปิดแสดง/ซ่อนการ์ด CRM Add-on บนหน้า Dashboard A1 ทันที',
      },
      {
        pin: 2,
        x: 55,
        y: 38,
        label: '4 การ์ด KPI ผลงานจริง (ทักษะเฉลี่ย · Pipeline · บันทึก A4 · พร้อมลงสนาม)',
        doWhat:
          'ตรวจเช็กตัวเลขทั้ง 4 การ์ดภายใน 10 วินาที: (1) "คะแนนทักษะเฉลี่ยทีม" เทียบเป้าหมาย 80+ พร้อมแถบ progress (2) "มูลค่า Pipeline ในมือ" และจำนวนดีล Hot ที่ต้องเร่งปิด (3) "บันทึกประชุม A4 จริง" ว่าครอบคลุมเซลส์กี่คนในทีม และ (4) "พร้อมลงสนาม" ว่ามีกี่คนที่ผ่านเกณฑ์ PASS แล้ว',
        whenToUse:
          'ใช้ช่วงเช้าก่อนเข้าประชุม Weekly Sales Sync หรือเปิดตรวจระหว่างวันเพื่อดูสุขภาพทีมขายแบบภาพรวม',
        outcome:
          'ตัวเลขทั้งหมดคำนวณสดอัตโนมัติจากบันทึกประชุม A4 และคะแนนซ้อม A10 ช่วยให้ผู้บริหารเห็นทั้งจุดอ่อนทักษะและมูลค่าดีลจริงโดยไม่ต้องรอทำรายงาน Excel',
      },
      {
        pin: 3,
        x: 45,
        y: 66,
        label: 'ตาราง "สรุปผลงานทีมและรายบุคคล (จาก A4 Hub)" และปุ่ม "โค้ช 1:1"',
        doWhat:
          'กดสลับเรียงลำดับด้วยปุ่ม "เรียงตามคะแนน" หรือ "เรียงตามคอล A4" เพื่อตรวจสอบวินัยการบันทึกของทีม จากนั้นดูคอลัมน์ "ทักษะที่ควรเสริม" (เช่น Closing หรือ Objection) และป้ายสถานะ PASS / NEEDS DRILL แล้วกดปุ่ม "โค้ช 1:1" ท้ายแถวของคนที่คะแนนต่ำกว่า 80 หรือกด "เปิดแผนโค้ช A8"',
        whenToUse:
          'ใช้ก่อนเริ่มนัด 1-on-1 Coaching ประจำสัปดาห์ หรือเมื่อต้องการประเมินว่าพนักงานขายคนใดพร้อมเข้าพบลูกค้ารายใหญ่ด้วยตัวเอง',
        outcome:
          'ส่งตัวกรองชื่อพนักงานขายและทักษะจุดอ่อนไปยังหน้า A8 (/team) เพื่อกำหนดแผนพัฒนา 30-60-90 วันและสร้างโจทย์ซ้อม Role-Play ใน A10',
      },
      {
        pin: 4,
        x: 85,
        y: 3,
        label: 'แถบตั้งค่า "KB 0%" · ไอคอนตั้งค่า · และปุ่ม "? คู่มือหน้านี้"',
        doWhat:
          'คลิกปุ่ม "KB 0%" เพื่อเปิดคลังความรู้และอัปโหลดไฟล์โบรชัวร์ แคตตาล็อกสินค้า ใบราคา และ Case Study จริงขององค์กร (PDF/ข้อความ) คลิกไอคอนฟันเฟืองเมื่อต้องการตั้งค่าโปรไฟล์ธุรกิจหรือการเชื่อมต่อ และคลิก "? คู่มือหน้านี้" เพื่ออ่านคำอธิบายการใช้งานของหน้านั้นแบบรวดเร็ว',
        whenToUse:
          'ใช้ในวันแรกที่ตั้งค่า Workspace บริษัท และทุกครั้งที่มีการออกสินค้าใหม่ ปรับราคา หรือเปลี่ยนโปรโมชันประจำไตรมาส',
        outcome:
          'ข้อมูลสินค้า ราคา และจุดขายจริงจากคลัง KB จะถูกป้อนให้ Agent A2, A3, A8 และ A10 ใช้อ้างอิงอัตโนมัติ ป้องกัน AI เดาข้อมูลหรือเสนอราคาผิด',
      },
    ],
    proTip:
      'วันแรกที่ตั้งค่า Workspace บริษัท แนะนำให้กดปุ่ม KB มุมขวาบนเพื่ออัปโหลดโบรชัวร์และใบราคา PDF เป็นลำดับแรก เพื่อให้ Agent ทุกตัวรู้จักสินค้าจริง ราคาจริง และจุดขายของทีมคุณตั้งแต่นาทีแรก',
  },
  {
    id: 'step-02',
    stepNumber: 'STEP 02',
    quickLabel: 'A2',
    agentBadge: 'A2 · FIRST MEETING',
    title: 'เตรียมก่อนพบลูกค้า (A2)',
    subtitle: 'วิจัยบริษัทลูกค้า & สร้าง Pre-Meeting Brief 1 หน้าก่อนเข้าพบ',
    route: '/prep',
    browserUrl: 'app.sale-aiteammate.com/prep',
    routeLabel: 'หน้าเตรียมก่อนพบลูกค้า (A2)',
    image: '/manual/screens/02_prep.png',
    downloadName: '02-a2-prep.png',
    roles: ['rep'],
    flow: {
      from: 'ก่อนเข้าพบ / ประชุมลูกค้า 10–15 นาที',
      here: 'ใส่ชื่อบริษัท · เว็บ/เพจ · ข้อความแชท',
      next: 'ได้ Pre-Meeting Brief -> เข้าประชุม & บันทึก A4',
    },
    actions: [
      {
        pin: 1,
        x: 31,
        y: 13,
        label: 'แท็บ "Research (A2)" / "Match (A3)" และช่องเลือก "ดีลที่ผูก"',
        doWhat:
          'ตรวจสอบว่าเลือกแท็บ "Research (A2)" เมื่อต้องการวิจัยข้อมูลบริษัทลูกค้าก่อนเข้าพบ จากนั้นเลือกชื่อดีลจาก dropdown "ดีลที่ผูก" มุมขวาบน (หรือเลือก "-- สร้าง/ค้นหาลูกค้าใหม่ --" สำหรับลูกค้าใหม่) และสามารถกดสลับไปแท็บ "Match (A3)" เพื่อดูการจับคู่สินค้ากับ Case Study เบื้องต้นได้ทันที',
        whenToUse:
          'ใช้ก่อนเข้าพบลูกค้าหน้างานหรือก่อนเปิดกล้องประชุมออนไลน์ 10–15 นาที เพื่อผูกการเตรียมข้อมูลเข้ากับดีลที่กำลังดูแล',
        outcome:
          'เชื่อมโยงข้อมูลวิจัยของลูกค้าเข้ากับโปรไฟล์ดีลใน A5 (CRM) และดึงจุดขายจากคลัง KB มาเตรียมพร้อมก่อนสร้างบรีฟ',
      },
      {
        pin: 2,
        x: 35,
        y: 54,
        label: 'ฟอร์ม "ชื่อบริษัทลูกค้า *", เว็บไซต์/Fanpage และช่องวางแชท/บรีฟจากเซลส์',
        doWhat:
          'พิมพ์ "ชื่อบริษัทลูกค้า *" ให้ถูกต้อง กรอก "เว็บไซต์บริษัท (ถ้ามี)" และ "Fanpage URL" จากนั้นในกล่องข้อความ "วางข้อความเกี่ยวกับลูกค้า / หน้า About / บรีฟจากเซลส์" ให้ก๊อปข้อความจากหน้าเกี่ยวกับเรา หรือแชท LINE ที่ลูกค้าเคยทักมาสอบถามปัญหาวางลงไปเพื่อให้ AI มีข้อเท็จจริงตั้งต้นมากที่สุด',
        whenToUse:
          'ใช้ทันทีหลังนัดหมายวันเวลาประชุมกับลูกค้าได้แล้ว หรือระหว่างทบทวนข้อมูลลูกค้าก่อนเดินทางไปพบ',
        outcome:
          'ระบบวิเคราะห์แยกข้อมูลข้อเท็จจริงออกจากข้อคาดการณ์ พร้อมติดป้าย "สมมติฐาน · ต้องยืนยัน" เสมอ เพื่อลดความเสี่ยงการจำข้อมูลผิดไปคุยกับลูกค้า',
      },
      {
        pin: 3,
        x: 35,
        y: 87,
        label: 'ปุ่ม "สร้าง Pre-Meeting Brief (A2)"',
        doWhat:
          'เมื่อกรอกข้อมูลในฟอร์มด้านซ้ายครบแล้ว ให้กดปุ่มสีน้ำเงิน "สร้าง Pre-Meeting Brief (A2)" เพื่อสั่งให้ AI สรุปโปรไฟล์ธุรกิจลูกค้า ประเด็นปัญหาที่น่าจะพบ เป้าหมายของรอบนี้ และชุดคำถามเปิดบทสนทนา (Discovery Questions) ออกมาแสดงทางด้านขวาแบบจบใน 1 หน้า',
        whenToUse:
          'กดหลังจากกรอกฟอร์มด้านซ้ายครบถ้วน หรือหลังจากกดดึงข้อมูลเว็บสด (Pin 4) เรียบร้อยแล้ว',
        outcome:
          'สร้างบรีฟ 1 หน้าพร้อมใช้พกเข้าห้องประชุม และบันทึกบริบทของลูกค้าส่งต่อไปช่วย A4 ถอดบทสนทนาและช่วย A3 ร่างใบเสนอราคาให้ตรงบริบทมากขึ้น',
      },
      {
        pin: 4,
        x: 92,
        y: 23,
        label: 'ปุ่ม "Generate Intel" ในการ์ด A2 · Client Intel (Live Scrape + AI)',
        doWhat:
          'หลังจากระบุ URL เว็บไซต์หรือ Fanpage URL ในช่องด้านซ้ายแล้ว ให้กดปุ่ม "Generate Intel" มุมขวาบนเพื่อให้ระบบดึงเนื้อหาจริงจากหน้าเว็บหรือเพจลูกค้ามาวิเคราะห์ประกอบ หากเว็บใดล็อกการดึงข้อมูลอัตโนมัติ ให้คัดลอกข้อความหน้าเว็บมาวางในช่องโน้ตด้านซ้ายแทน',
        whenToUse:
          'ใช้เมื่อลูกค้ามีเว็บไซต์บริษัทหรือเพจ Facebook และต้องการสรุปข้อมูลบริการ/กลุ่มลูกค้าของเขาอย่างรวดเร็วโดยไม่ต้องเปิดอ่านทีละหน้า',
        outcome:
          'เติมข้อมูลจริงล่าสุด (Live Intel) เข้าสู่ชุดวิเคราะห์ทางฝั่งขวา ทำให้ Pre-Meeting Brief แม่นยำและมีแหล่งที่มาอ้างอิงชัดเจน',
      },
    ],
    proTip:
      'แม้ลูกค้ายังไม่มีเว็บไซต์เป็นทางการ แค่ก๊อปข้อความแชท LINE ที่ลูกค้าทักมาถามสั้นๆ วางในช่องข้อความด้านซ้าย ระบบก็สามารถจับประเด็นความต้องการและสร้างชุดคำถามเจาะลึกก่อนเข้าพบได้ทันที',
  },
  {
    id: 'step-03',
    stepNumber: 'STEP 03',
    quickLabel: 'A4',
    agentBadge: 'A4 · CORE HUB',
    title: 'บันทึกประชุม Hub (A4)',
    subtitle: 'หัวใจของระบบ — อัดหรือวางแชทครั้งเดียว ข้อมูลไหลครบ A3–A10',
    route: '/record',
    browserUrl: 'app.sale-aiteammate.com/record',
    routeLabel: 'หน้าบันทึกประชุม Hub (A4)',
    image: '/manual/screens/03_record.png',
    downloadName: '03-a4-record-hub.png',
    roles: ['rep'],
    flow: {
      from: 'ระหว่างคุย หรือทันทีหลังจบประชุม/วางสาย',
      here: 'ยืนยัน PDPA -> นำเข้าเสียง/แชท -> กดวิเคราะห์ MoM',
      next: 'ส่งร่าง A5 + ป้อน A3/A6/A7/A8 + สร้างโจทย์ A10',
    },
    actions: [
      {
        pin: 1,
        x: 38,
        y: 11,
        label: 'กล่องติ๊กยืนยัน "ความยินยอม PDPA ก่อนใช้เสียง"',
        doWhat:
          'แจ้งขออนุญาตผู้ร่วมประชุมก่อนทำการบันทึกเสียงทุกครั้ง จากนั้นคลิกติ๊กถูกที่กล่อง "ความยินยอม PDPA ก่อนใช้เสียง" แถบบนสุดของหน้าจอเพื่อปลดล็อกปุ่มอัปโหลดไฟล์เสียงและไมค์สดให้ทำงาน (กรณีวางข้อความแชท LINE สามารถใช้งานได้ทันทีโดยให้ปกปิดข้อมูลส่วนตัวอ่อนไหวก่อนวาง)',
        whenToUse:
          'ทำเป็นขั้นตอนแรกเสมอ ก่อนกดอัดเสียงจากไมค์สดหรือก่อนนำเข้าไฟล์เสียงบันทึกการสนทนาจาก Zoom/มือถือ',
        outcome:
          'ยืนยันความถูกต้องตาม พ.ร.บ.คุ้มครองข้อมูลส่วนบุคคล (PDPA) โดยระบบจะลบไฟล์เสียงชั่วคราวทิ้งทันทีหลังถอดข้อความเสร็จสมบูรณ์',
      },
      {
        pin: 2,
        x: 35,
        y: 21,
        label: 'ปุ่มเลือก "First Meeting / Proposal Meeting", ชื่อเซลส์ และดีลใน CRM',
        doWhat:
          'คลิกสลับประเภทการคุยให้ตรงสถานการณ์จริงระหว่าง "First Meeting (สำรวจปัญหา)" หรือ "Proposal Meeting (เสนอราคา)" จากนั้นเลือกชื่อในช่อง "พนักงานขายที่เข้าประชุม (Rep)" และเลือกดีลเป้าหมายในช่อง "ผูกกับดีลใน CRM" (หรือเลือกสร้างดีลใหม่ใน CRM อัตโนมัติสำหรับลูกค้าใหม่)',
        whenToUse:
          'ตั้งค่าก่อนกดอัดเสียงหรือก่อนกดวิเคราะห์ข้อความทุกครั้ง เพื่อให้ข้อมูลและคะแนนถูกบันทึกเข้าดีลและตัวบุคคลที่ถูกต้อง',
        outcome:
          'AI ใช้เกณฑ์ประเมินคะแนนที่เหมาะกับรอบการขายนั้น ส่งคะแนนเข้าโปรไฟล์เซลส์บน A1/A8 และเตรียมร่างอัปเดตให้ตรงดีลใน A5 CRM',
      },
      {
        pin: 3,
        x: 58,
        y: 43,
        label: '3 ช่องทางนำเข้าข้อมูล: "วางแชท LINE / ข้อความ" · "อัปโหลดเสียง" · "ไมค์สด"',
        doWhat:
          'เลือกช่องทางที่สะดวกที่สุด: (1) "วางแชท LINE / ข้อความ" ก๊อปแชทลูกค้าหรือพิมพ์สรุปสั้นๆ ลงในกล่องใหญ่ (2) "อัปโหลดเสียง" เลือกไฟล์เสียง MP3/M4A/WAV (สูงสุด 25MB) จากมือถือหรือโปรแกรมประชุมออนไลน์ หรือ (3) "ไมค์สด" กดปุ่มบันทึกเสียงระหว่างสนทนาบนหน้าเว็บโดยตรง',
        whenToUse:
          'ใช้แท็บ "ไมค์สด" ขณะเข้าพบลูกค้า หรือใช้แท็บ "อัปโหลดเสียง / วางแชท" ภายใน 5 นาทีหลังจบการคุยเพื่อเก็บรายละเอียดครบทุกประโยค',
        outcome:
          'ถอดเสียงสนทนาภาษาไทยและอังกฤษเป็นข้อความ Transcript ที่พร้อมสกัดข้อมูลสำคัญและข้อโต้แย้งออกมาวิเคราะห์',
      },
      {
        pin: 4,
        x: 88,
        y: 81,
        label: 'ปุ่ม "วิเคราะห์ข้อความเป็น MoM"',
        doWhat:
          'ตรวจความเรียบร้อยของข้อมูลแล้วกดปุ่ม "วิเคราะห์ข้อความเป็น MoM" มุมขวาล่าง ระบบจะประมวลผลสรุปรายงานการประชุม (MoM), สกัดงบประมาณ/BANT, ดึงข้อโต้แย้งของลูกค้า, วาง Next Steps และประเมินคะแนนทักษะ 4 แกนของเซลส์แสดงผลทันทีด้านล่าง',
        whenToUse:
          'กดเป็นขั้นตอนสุดท้ายหลังจากวางข้อความแชท ถอดเสียงไฟล์ หรือหยุดอัดไมค์สดเสร็จสิ้นแล้ว',
        outcome:
          'ข้อมูลไหลครบทั้งระบบ: ส่งร่างอัปเดตเข้า A5 รออนุมัติ, ป้อนความต้องการลูกค้าให้ A3 ร่างใบเสนอราคา, ส่งหลักฐานเข้า A6/A7/A9, อัปเดตคะแนน A1/A8 และแปลงจุดติดขัดเป็นเคสซ้อมใน A10',
      },
    ],
    proTip:
      'ก่อนกดวางข้อความแชทจาก LINE ลูกค้า ควรลบบรรทัดที่มีเลขบัตรประชาชน เลขบัญชี หรือข้อมูลส่วนบุคคลอ่อนไหวออกก่อนทุกครั้ง ตามคำแนะนำด้านบนกล่องข้อความเพื่อให้ปลอดภัยตามมาตรฐาน PDPA สูงสุด',
  },
  {
    id: 'step-04',
    stepNumber: 'STEP 04',
    quickLabel: 'A3',
    agentBadge: 'A3 · PROPOSAL',
    title: 'Proposal & ใบเสนอราคา (A3)',
    subtitle: 'Auto-Match แพ็กเกจจากประชุมจริง & ออกใบเสนอราคา 3 ระดับพร้อมลิงก์ /q/',
    route: '/proposals',
    browserUrl: 'app.sale-aiteammate.com/proposals',
    routeLabel: 'หน้า Proposal & ใบเสนอราคา (A3)',
    image: '/manual/screens/04_proposals.png',
    downloadName: '04-a3-proposals.png',
    roles: ['rep'],
    flow: {
      from: 'ได้ Pain Point และงบประมาณจาก A4',
      here: 'เลือกแพ็กเกจแนะนำ -> ตรวจร่าง 3 ระดับ',
      next: 'ส่งลิงก์ /q/ หรือ PDF ให้ลูกค้า -> ติดตามใน A6',
    },
    actions: [
      {
        pin: 1,
        x: 35,
        y: 16,
        label: 'การ์ด "Auto-Match (Zero-input)" และแถบ Self-Learning Knowledge',
        doWhat:
          'ดูอันดับแพ็กเกจที่ AI คำนวณความเหมาะสมให้อัตโนมัติทางฝั่งซ้ายโดยไม่ต้องพิมพ์คำสั่งใหม่ ระบบนำบันทึกประชุม A4 มาจับคู่กับข้อมูลในคลัง KB และโชว์แถบ "Self-Learning Knowledge Level" เพื่อบอกว่า AI เรียนรู้บริบทจากบันทึกประชุมจริงของทีมไปแล้วกี่ครั้ง',
        whenToUse:
          'เปิดใช้ทันทีหลังจากบันทึกประชุมรอบ First Meeting หรือรอบ Demo ใน A4 เสร็จ และต้องเตรียมส่งใบเสนอราคาให้ลูกค้าภายในวันเดียวกัน',
        outcome:
          'คัดกรองตัวเลือกแพ็กเกจ 3 ระดับที่ตรงกับขนาดทีมและปัญหาของลูกค้ามากที่สุด ช่วยลดเวลานั่งเรียบเรียงสเปกใหม่ตั้งแต่ศูนย์',
      },
      {
        pin: 2,
        x: 58,
        y: 19,
        label: 'ปุ่ม "เลือกแพ็กเกจนี้" และกล่อง "Case Study ที่ตรง Pain Point"',
        doWhat:
          'อ่านเหตุผลแนะนำแพ็กเกจหลัก (เช่น Enterprise หรือ Growth) และตรวจสอบการ์ด "Case Study ที่ตรง Pain Point" ด้านขวาว่าตรงกลุ่มอุตสาหกรรมลูกค้าหรือไม่ (หากคลัง KB ยังว่าง กด "อัปโหลดข้อมูลใน KB" เพื่อเพิ่มเคสจริงได้ทันที) จากนั้นคลิกปุ่มสีน้ำเงิน "เลือกแพ็กเกจนี้" เพื่อนำเข้าร่างใบเสนอราคา',
        whenToUse:
          'ใช้เมื่อต้องการยืนยันแพ็กเกจแนะนำหลักและแนบกรณีศึกษาตัวอย่างเพิ่มความมั่นใจให้ผู้มีอำนาจตัดสินใจฝั่งลูกค้า',
        outcome:
          'อัปเดตตัวเลขงบประมาณ ขอบเขตแพ็กเกจ และตัวอย่างความสำเร็จลงในใบเสนอราคาฝั่งขวาโดยอัตโนมัติ',
      },
      {
        pin: 3,
        x: 75,
        y: 54,
        label: 'เอกสาร "ใบเสนอราคา & ข้อเสนอโครงการ" (Executive Summary & 3-Tier Quotation)',
        doWhat:
          'ตรวจความถูกต้องของเลขที่เอกสาร (เช่น QT-2026-0001), ชื่อบริษัทและผู้รับ, หัวข้อ "1. บทสรุปผู้บริหาร (EXECUTIVE SUMMARY)", "ประเด็นปัญหาหลักที่โครงการนี้แก้ไข" และตารางเปรียบเทียบ "2. ทางเลือกแพ็กเกจ (3-TIER QUOTATION)" จากนั้นกดสร้างลิงก์ออนไลน์ /q/ หรือส่งออก PDF (ระบบมี Margin Guard เตือนเมื่อใส่ส่วนลดเกินเกณฑ์)',
        whenToUse:
          'ใช้ตรวจทานความครบถ้วนก่อนกดส่งใบเสนอราคาให้ลูกค้าทาง LINE หรืออีเมล',
        outcome:
          'ได้เอกสารข้อเสนอระดับองค์กรพร้อมลิงก์ใบเสนอราคาออนไลน์ /q/ ที่บันทึกสถิติการเปิดอ่าน เพื่อส่งสัญญาณให้ทีมตามงานได้ตรงจังหวะใน A6',
      },
      {
        pin: 4,
        x: 35,
        y: 93,
        label: 'กล่อง "ข้อมูลเอกสาร & เลือกดีลลูกค้า" (ดีลจาก Pipeline CRM)',
        doWhat:
          'คลิกช่อง "ดีลจาก Pipeline CRM" เพื่อสลับเปลี่ยนดีลที่ต้องการออกใบเสนอราคา พร้อมตั้งค่า "เลขที่ใบเสนอราคา" และวันที่หมดอายุในช่อง "ใช้ได้ถึง (Valid Until)" ให้ตรงกับรอบโปรโมชันหรือกำหนดวันตัดสินใจที่ตกลงกับลูกค้าไว้',
        whenToUse:
          'ใช้เมื่อต้องการสร้างใบเสนอราคาให้ดีลอื่นใน Pipeline หรือต้องการกำหนดวันหมดอายุราคาเพื่อเร่งการตัดสินใจปิดดีล',
        outcome:
          'ดึงประวัติการคุยและผู้ติดต่อของดีลที่เลือกมาสร้างเอกสารใหม่ทันที พร้อมผูกประวัติใบเสนอราคาเข้ากับดีลใน A5 CRM อัตโนมัติ',
      },
    ],
    proTip:
      'ส่งลิงก์ใบเสนอราคาออนไลน์ /q/ แนบไปพร้อมกับไฟล์ PDF เสมอ เพื่อให้เห็นจังหวะที่ลูกค้าเปิดอ่านใบเสนอราคาจริง และโทรติดตามในขณะที่ลูกค้ากำลังพิจารณาได้ตรงเวลา',
  },
  {
    id: 'step-05',
    stepNumber: 'STEP 05',
    quickLabel: 'A5',
    agentBadge: 'A5 · AUTO-CRM & SYNC',
    title: 'Auto-CRM & เชื่อม Salesforce/Make.com (A5)',
    subtitle: 'อนุมัติร่างอัปเดตจาก A4 และซิงก์เข้า CRM องค์กรโดยไม่ต้องคีย์มือซ้ำ',
    route: '/crm',
    browserUrl: 'app.sale-aiteammate.com/crm',
    routeLabel: 'หน้า Auto-CRM & Pipeline (A5)',
    image: '/manual/screens/05_crm.png',
    downloadName: '05-a5-crm.png',
    roles: ['rep'],
    flow: {
      from: 'A4 ส่งร่างอัปเดตดีลเข้ามา',
      here: 'ตรวจสอบ & อนุมัติร่าง A5 -> กดส่ง Webhook',
      next: 'ข้อมูลไหลเข้า Salesforce / HubSpot / Sheets',
    },
    actions: [
      {
        pin: 1,
        x: 85,
        y: 12,
        label: 'สวิตช์ "โหมด CRM": Companion (มี CRM อยู่แล้ว) / Native Google Sheet',
        doWhat:
          'เลือกโหมดการทำงานที่มุมขวาบนให้ตรงกับระบบของบริษัท: กด "Companion (มี CRM อยู่แล้ว)" หากบริษัทใช้งาน Salesforce, HubSpot, Zoho, Pipedrive หรือ Bitrix24 อยู่แล้ว หรือเลือก "Native Google Sheet" หากต้องการใช้หน้านี้จัดการ Pipeline และซิงก์ลง Google Sheet สำหรับทีมที่ยังไม่มี CRM',
        whenToUse:
          'เลือกตั้งค่าครั้งแรกเมื่อเริ่มใช้งานทีม หรือเมื่อมีการเชื่อมต่อ/เปลี่ยนแปลงระบบ CRM หลักขององค์กร',
        outcome:
          'ปรับรูปแบบแผงเชื่อมต่อด้านล่างและควบคุมการแสดงผลการ์ด CRM Add-on บนหน้า A1 Dashboard ให้ทำงานสอดคล้องกันไม่ซ้ำซ้อน',
      },
      {
        pin: 2,
        x: 67,
        y: 45,
        label: 'ปุ่ม "ดาวน์โหลด Make.com Blueprint (.json)" และ "ส่งข้อมูลดีล & MoM ไปยัง CRM Webhook"',
        doWhat:
          'กด "ดาวน์โหลด Make.com Blueprint (.json)" เพื่อนำไฟล์เทมเพลตไป Import เข้า Make.com (หรือเชื่อมผ่าน Zapier / n8n) แล้วนำ Webhook URL (HTTPS) มาวางในช่องด้านซ้าย พร้อมกรอก Signing Secret (HMAC-SHA256) เสร็จแล้วกดปุ่มสีน้ำเงิน "ส่งข้อมูลดีล & MoM ไปยัง CRM Webhook"',
        whenToUse:
          'ตั้งค่า Blueprint และ Webhook URL ครั้งเดียวตอนเปิดใช้งาน แล้วกดปุ่มส่ง Webhook ทุกครั้งที่ต้องการอัปเดตดีลและ MoM ล่าสุดไปยัง CRM บริษัท',
        outcome:
          'ยิงข้อมูลดีลสูงสุด 100 ดีลและบันทึกประชุม 50 รายการ (Event: deal.synced พร้อม Header ลายเซ็น x-aiteammate-signature) เข้า Salesforce / HubSpot / Zoho / Pipedrive / Bitrix24 ทันที',
      },
      {
        pin: 3,
        x: 91,
        y: 80,
        label: 'ปุ่ม "เปิดร่าง A5 รออนุมัติ" ในแถบ Human-in-the-Loop',
        doWhat:
          'เมื่อเห็นแถบแจ้งเตือน "รอตรวจสอบ X ร่าง" ให้คลิกปุ่ม "เปิดร่าง A5 รออนุมัติ" ทางขวา เพื่อตรวจดูรายการเปรียบเทียบ (Diff) ที่ AI สกัดมาจากประชุม A4 ทั้ง Stage ใหม่ มูลค่าดีล ข้อมูล BANT และวันที่ติดตามถัดไป ปรับแก้เฉพาะจุดหากต้องการแล้วกดอนุมัติ',
        whenToUse:
          'ใช้ทันทีหลังจากกดวิเคราะห์ประชุมใน A4 เสร็จ หรือเปิดเคลียร์คิวร่างรออนุมัติช่วงเย็นก่อนเลิกงานทุกวัน',
        outcome:
          'ป้องกันข้อมูลผิดพลาดไหลเข้าสู่ CRM หลักโดยตรง ด้วยการให้มนุษย์ตรวจสอบก่อนบันทึก (Human-in-the-Loop) ทำให้อัปเดต Pipeline แม่นยำ 100%',
      },
      {
        pin: 4,
        x: 47,
        y: 64,
        label: 'แถบกรอง "ทั้งหมด / Hot / Warm / Cold", สลับ "ตาราง / Kanban" และ Import/Export CSV',
        doWhat:
          'คลิกตัวกรอง "Hot / Warm / Cold" เพื่อคัดเฉพาะดีลร้อนที่ต้องรีบปิดการขาย สลับมุมมองระหว่าง "ตาราง" (ดูความครบของป้าย BANT และวันติดตามถัดไป) กับ "Kanban" (ลากย้าย Stage) รวมถึงใช้ช่องค้นหา ปุ่ม "+ เพิ่มดีล" ปุ่ม "นำเข้า CSV / Export MKT CSV" และ "Cold Email"',
        whenToUse:
          'ใช้ระหว่างวันเพื่อจัดลำดับดีล Hot ที่ต้องโทรซ้ำ หรือใช้ช่วงประชุม Pipeline Review เพื่อลากปรับ Stage และตรวจอายุ BANT',
        outcome:
          'บริหารจัดการดีลทั้งหมดจบในหน้าเดียว เห็นจุดขาดของ BANT (Budget, Authority, Need, Timeline) ทันที และส่งสัญญาณดีลค้างนานให้ A6 ติดตามต่อ',
      },
    ],
    proTip:
      'ควรกรอก Signing Secret (HMAC-SHA256) ก่อนเปิดใช้งาน Outbound Webhook เสมอ เพื่อให้ Make.com, Zapier หรือเซิร์ฟเวอร์ของคุณตรวจสอบลายเซ็น Header x-aiteammate-signature ป้องกันการยิงข้อมูลปลอมเข้าสู่ CRM องค์กร',
  },
  {
    id: 'step-06',
    stepNumber: 'STEP 06',
    quickLabel: 'A6-9',
    agentBadge: 'A6 · A7 · A9 INSIGHTS',
    title: 'ติดตามลูกค้า & วิเคราะห์ธุรกิจ (A6 · A7 · A9)',
    subtitle: 'รู้ทันสาเหตุชนะ–แพ้จากหลักฐานประชุมจริง พร้อมสรุปดีล 1 หน้าและที่ปรึกษา 4 มิติ',
    route: '/insights',
    browserUrl: 'app.sale-aiteammate.com/insights',
    routeLabel: 'หน้า Insights (A6 · A7 · A9)',
    image: '/manual/screens/06_insights.png',
    downloadName: '06-a6-a7-a9-insights.png',
    roles: ['rep', 'manager'],
    flow: {
      from: 'สะสมบันทึกประชุม A4 ครบ >= 3 ดีล',
      here: 'ดู Win/Loss (A6) · สรุป 1 หน้า (A7) · ที่ปรึกษา 4 มิติ (A9)',
      next: 'ปรับสคริปต์/ราคา & ส่งโจทย์ซ้อมเข้า A8/A10',
    },
    actions: [
      {
        pin: 1,
        x: 42,
        y: 11,
        label: '3 แท็บหลัก: "Follow-Up & Win/Loss (A6)" · "One-Page Account Brief (A7)" · "Business Advisor 4 มิติ (A9)"',
        doWhat:
          'สลับเลือกมุมมองตามงานที่ต้องการ: แท็บ "Follow-Up & Win/Loss (A6)" เพื่อดูแจ้งเตือนติดตามดีลและเหตุผลชนะ-แพ้, แท็บ "One-Page Account Brief (A7)" เพื่ออ่านสรุปประวัติลูกค้า 1 หน้าจบก่อนโทรซ้ำ และแท็บ "Business Advisor 4 มิติ (A9)" เพื่อดูคำแนะนำกลยุทธ์สินค้า ราคา ตลาด และการขายสำหรับผู้บริหาร',
        whenToUse:
          'เซลส์เปิดแท็บ A7 ก่อนโทร Follow-up ลูกค้าเดิม; หัวหน้าทีมและผู้บริหารเปิดแท็บ A6 และ A9 ในวงประชุมกลยุทธ์ประจำสัปดาห์/ประจำเดือน',
        outcome:
          'ทีมขายและฝ่ายบริหารเห็นความจริงชุดเดียวกันจากหลักฐานห้องประชุม A4 ลดการถกเถียงด้วยความรู้สึกส่วนตัว',
      },
      {
        pin: 2,
        x: 52,
        y: 20,
        label: 'แถบตัวกรอง "ช่วงเวลา (7/30/90 วัน)", "Stage", "Won / Lost" และช่องค้นหา',
        doWhat:
          'คลิกกำหนดช่วงเวลาที่ต้องการ (7 วัน, 30 วัน, 90 วัน หรือทั้งหมด) กรองเฉพาะรอบ "First Meeting" หรือ "Proposal" สลับดูเฉพาะดีล "Won" หรือ "Lost" และพิมพ์คีย์เวิร์ดในช่องค้นหาด้านขวา (เช่น ชื่อคู่แข่ง, ส่วนลด, เครดิตเทอม) เพื่อเจาะดูเฉพาะกลุ่มปัญหา',
        whenToUse:
          'ใช้เมื่อต้องการตรวจสอบว่าปัญหาการหลุดดีลกระจุกตัวอยู่ในช่วงเวลาใด รอบการคุยไหน หรือมาจากข้อโต้แย้งเรื่องอะไร',
        outcome:
          'อัปเดตตัวเลข Win Rate และรายการหลักฐานด้านล่างให้สอดคล้องกับกลุ่มดีลที่กำลังสืบค้นแบบทันที',
      },
      {
        pin: 3,
        x: 54,
        y: 41,
        label: '3 การ์ดสรุป: "ดีลปิดสำเร็จ (Won)" · "หลุดดีล (Lost)" · "อัตราชนะที่มีหลักฐาน (n >= 3)"',
        doWhat:
          'เปรียบเทียบจำนวนและมูลค่าดีลฝั่งซ้าย (ดีลปิดสำเร็จ Won) กับฝั่งกลาง (มูลค่าโอกาสที่เสียไปจากดีล Lost) จากนั้นเช็กการ์ดขวา "อัตราชนะที่มีหลักฐาน (n >= 3)" ซึ่งมีระบบ Honesty Guard คอยกำกับว่าต้องมีบันทึกประชุม A4 ยืนยันครบอย่างน้อย 3 ดีลขึ้นไปจึงคำนวณอัตราชนะจริง',
        whenToUse:
          'ใช้ประเมินประสิทธิภาพการปิดการขายจริงประจำเดือน และประเมินความน่าเชื่อถือของฐานข้อมูลก่อนนำไปตัดสินใจเรื่องราคาหรือเป้าทีม',
        outcome:
          'ได้ค่า Win Rate ที่อ้างอิงจากบทสนทนาจริงในห้องประชุม ไม่บิดเบือนจากข้อมูลดิบที่ขาดการบันทึก',
      },
      {
        pin: 4,
        x: 54,
        y: 68,
        label: 'ตารางเทียบ "ปัจจัยหนุนปิดการขายสำเร็จ (Top Win Drivers)" vs "สาเหตุหลักที่หลุดดีล (Top Loss Reasons)"',
        doWhat:
          'อ่านสรุปปัจจัยชนะฝั่งซ้าย (เช่น แผน Onboarding 14 วันหรือตาราง ROI) เทียบกับสาเหตุหลุดดีลฝั่งขวา (เช่น เงื่อนไขส่วนลด 15% หรือคู่แข่งตัดราคา) โดยทุกข้อมีป้าย "หลักฐาน A4: rec-..." กำกับจำนวนดีลและรหัสบันทึกประชุมต้นทางให้ตรวจสอบย้อนกลับได้ทุกบรรทัด',
        whenToUse:
          'ใช้ตอนถอดบทเรียนสิ้นเดือนเพื่อนำจุดแข็งมาขยายผลเป็นมาตรฐานทีม และคัดกรองข้อโต้แย้งยอดฮิตไปแก้เกม',
        outcome:
          'นำสาเหตุที่หลุดดีลบ่อยไปเขียนวิธีตอบใน A8 (Shadow Learning) และส่งเป็นโจทย์ฝึกซ้อมใน A10 เพื่อให้เซลส์รับมือได้ในการเจอลูกค้ารอบถัดไป',
      },
    ],
    proTip:
      'ระบบ A6 และ A9 มี Honesty Guard บังคับให้สรุปจากบันทึกประชุมจริงใน A4 อย่างน้อย 3 ดีลขึ้นไป (n >= 3) ยิ่งทีมขายบันทึกประชุม A4 สม่ำเสมอเท่าไร คำแนะนำด้านโปรโมชันและจุดขายยิ่งเฉียบคมขึ้นเท่านั้น',
  },
  {
    id: 'step-07',
    stepNumber: 'STEP 07',
    quickLabel: 'A8',
    agentBadge: 'A8 · MANAGER COACH',
    title: 'โค้ชทีมขาย 30-60-90 & Shadow Learning (A8)',
    subtitle: 'เชิญทีมเข้า Workspace และสอนสไตล์การปิดดีลของ Manager ให้ AI จำ',
    route: '/team',
    browserUrl: 'app.sale-aiteammate.com/team',
    routeLabel: 'หน้าโค้ชทีมขาย (A8)',
    image: '/manual/screens/07_team.png',
    downloadName: '07-a8-team.png',
    roles: ['manager'],
    flow: {
      from: 'Sales Manager / หัวหน้าทีมขาย',
      here: 'เชิญทีม + ป้อนสไตล์การโค้ชจริง (Shadow Learning)',
      next: 'ป้อน DNA สู่ A3 · แผน 30-60-90 (A8) · Role-Play (A10)',
    },
    actions: [
      {
        pin: 1,
        x: 28,
        y: 27,
        label: 'การ์ด "สมาชิกทีมและลิงก์คำเชิญ (Cloud Workspace)" และปุ่ม "เข้าสู่ระบบเพื่อจัดการทีมจริง"',
        doWhat:
          'คลิกปุ่มสีน้ำเงิน "เข้าสู่ระบบเพื่อจัดการทีมจริง" เพื่อออกจากโหมดทดลองเข้าสู่ Cloud Workspace ขององค์กร จากนั้นสร้างลิงก์คำเชิญ (/invite) ส่งให้พนักงานขายทุกคนเข้าร่วมและตั้งสิทธิ์เป็น Manager หรือ Sales Rep พร้อมสลับแท็บ "แบบทดสอบเสริม (Optional)" ด้านบนได้เมื่อต้องการตรวจความรู้ทีม',
        whenToUse:
          'ใช้เมื่อตั้งค่าทีมครั้งแรก หรือทุกครั้งที่มีพนักงานขายคนใหม่เข้ามาร่วมทีม (Onboarding)',
        outcome:
          'รวบรวมพนักงานขายทุกคนให้อยู่ภายใต้ Workspace เดียวกันอย่างปลอดภัย (Multi-Tenant RLS) เพื่อให้คะแนน A4 และ A10 ไหลขึ้น A1 ครบทุกคน',
      },
      {
        pin: 2,
        x: 76,
        y: 49,
        label: 'ปุ่ม "หัวข้อตัวอย่าง" (รับมือข้อโต้แย้งราคา · เปิดการขาย B2B · ปิดการขายรอบ Proposal)',
        doWhat:
          'คลิกเลือกปุ่ม "หัวข้อตัวอย่าง" มุมขวาของกรอบ Shadow Learning เช่น "รับมือข้อโต้แย้งราคา", "เปิดการขาย B2B" หรือ "ปิดการขายรอบ Proposal" เพื่อให้ระบบเติมหัวข้อและโครงร่างคำสอนตั้งต้นให้อัตโนมัติ พร้อมสังเกตตัวนับ "Playbook X รายการ" และป้าย "ป้อนเข้า A3 · A8 · A10" ด้านบน',
        whenToUse:
          'ใช้ตอนเริ่มต้นสร้าง Playbook ของทีมครั้งแรกเมื่ออยากประหยัดเวลา ไม่ต้องคิดหัวข้อเองจากศูนย์',
        outcome:
          'ได้โครงหัวข้อสถานการณ์จริงที่พบบ่อย พร้อมกรอกคำแนะนำสไตล์เฉพาะตัวของหัวหน้าทีมลงไปได้ทันที',
      },
      {
        pin: 3,
        x: 55,
        y: 65,
        label: 'ช่อง "หัวข้อการโค้ช / สถานการณ์การขาย" และช่อง "บันทึกคำแนะนำ / สไตล์การโค้ชจริงของหัวหน้าทีม"',
        doWhat:
          'ระบุชื่อสถานการณ์ในช่องบนให้ชัดเจน (เช่น "วิธีรับมือลูกค้าขอลดราคา 20%") จากนั้นพิมพ์หรือวางคำพูดตัวอย่างที่ Manager ใช้ปิดดีลได้ผลจริง ขั้นตอนการยื่นข้อเสนอแลกเปลี่ยน รวมถึง "สิ่งที่ห้ามพูดกับลูกค้า" ในช่องใหญ่ด้านล่าง',
        whenToUse:
          'ใช้หลังจบการประชุมโค้ชทีม, หลังลงพื้นที่ช่วยเซลส์ปิดดีลสำเร็จ, หรือเมื่อพบข้อโต้แย้งที่ทีมตอบพลาดซ้ำๆ จากหน้า A6',
        outcome:
          'ถอดบทเรียนและคำพูดจริงที่เคยอยู่เฉพาะกับหัวหน้าทีม มาจัดเก็บเป็น DNA การขายที่ระบบ AI สามารถนำไปใช้สอนต่อได้ทุกคน',
      },
      {
        pin: 4,
        x: 89,
        y: 77,
        label: 'ปุ่ม "+ บันทึกให้ AI เรียนรู้สไตล์ทีม"',
        doWhat:
          'เมื่อพิมพ์แนวทางเรียบร้อยแล้ว ให้กดปุ่ม "+ บันทึกให้ AI เรียนรู้สไตล์ทีม" มุมขวาล่าง รายการจะถูกจัดเก็บใน "คลังสไตล์การโค้ชที่ AI กำลังเรียนรู้" ทันที จากนั้นเลื่อนหน้าจอลงเพื่อตรวจดูแผนพัฒนา 30-60-90 วันรายบุคคล และ Heatmap ข้อโต้แย้งที่ทีมเจอบ่อยด้านล่าง',
        whenToUse:
          'กดบันทึกทุกครั้งที่เขียนหรืออัปเดตแนวทางการโค้ชใหม่เสร็จ เพื่อเปิดใช้งานกฎการขายชุดนั้นทันที',
        outcome:
          'ส่งบริบทสไตล์ของ Manager เข้าสู่ 3 Agent อัตโนมัติ: ช่วยร่างสคริปต์ในใบเสนอราคา A3, วางแผนพัฒนาคนใน A8 และเป็นเกณฑ์ฝึกโหมด "พรีเซนต์ตามต้นแบบหัวหน้า" ใน A10',
      },
    ],
    proTip:
      'หัวหน้าทีมไม่จำเป็นต้องเขียนคู่มือยาวหลายสิบหน้า แค่ป้อนตัวอย่างคำตอบจริง 3–5 สถานการณ์ที่ลูกค้าชอบต่อรองบ่อยที่สุดลงใน Shadow Learning AI ก็สามารถนำสไตล์นั้นไปโค้ชเซลส์ทั้งทีมได้ทันที',
  },
  {
    id: 'step-08',
    stepNumber: 'STEP 08',
    quickLabel: 'A10',
    agentBadge: 'A10 · ROLE-PLAY ARENA',
    title: 'AI Role-Play Coach (A10)',
    subtitle: 'ห้องซ้อมรับมือข้อโต้แย้งจากประชุมจริง A4 พร้อม Live Scorecard 4 แกน',
    route: '/roleplay',
    browserUrl: 'app.sale-aiteammate.com/roleplay',
    routeLabel: 'หน้า AI Role-Play Coach (A10)',
    image: '/manual/screens/08_roleplay.png',
    downloadName: '08-a10-roleplay.png',
    roles: ['manager'],
    flow: {
      from: 'A4 สกัดข้อโต้แย้งจริง + A7/A8 ชี้จุดอ่อน',
      here: 'เลือกเคสจำลอง & บทบาทลูกค้า -> ซ้อมโต้ตอบจริง',
      next: 'ผ่านเกณฑ์ Live Scorecard 80+ -> อัปเดต PASS บน A1',
    },
    actions: [
      {
        pin: 1,
        x: 50,
        y: 14,
        label: 'แถบ "สรุปพัฒนาการ Role-Play" และกราฟเส้นเทียบเกณฑ์ผ่าน 80 คะแนน',
        doWhat:
          'ตรวจดู "คะแนนล่าสุด" ของคุณ (เช่น 70/100) เปรียบเทียบส่วนต่างกับรอบก่อนหน้า จำนวนเซสชันที่ซ้อมสะสม และดูกราฟแนวโน้มมุมขวาบนเทียบกับ "เส้นประ = เกณฑ์ 80" เพื่อประเมินว่าทักษะการรับมือข้อโต้แย้งพร้อมลงสนามจริงแล้วหรือยัง',
        whenToUse:
          'เช็กก่อนเริ่มซ้อมทุกครั้งเพื่อดูจุดตั้งต้น และเช็กทันทีหลังจบเซสชันซ้อมเพื่อวัดพัฒนาการของตัวเอง',
        outcome:
          'เห็นความคืบหน้าเป็นตัวเลขชัดเจน และส่งสถิติขึ้นหน้า A1 Dashboard เพื่อให้หัวหน้าทีมทราบว่าใครผ่านเกณฑ์พร้อมลงสนามแล้ว',
      },
      {
        pin: 2,
        x: 42,
        y: 50,
        label: 'การ์ด "โจทย์จากบันทึกประชุมจริง A4 + จุดอ่อน A7 (PDPA Anonymized)" และปุ่ม "เริ่มซ้อม"',
        doWhat:
          'เลือกการ์ดเคสจำลองที่ AI ดึงข้อโต้แย้งจริงจากบันทึกประชุม A4 มาจับคู่กับจุดอ่อนของคุณใน A7 (มีการปกปิดชื่อลูกค้าและข้อมูลองค์กรจริงด้วยป้าย "ปกปิดชื่อตาม PDPA") ดูป้ายจุดอ่อนด้านบนการ์ด เช่น Closing หรือ Objection แล้วกดปุ่มสีน้ำเงิน "เริ่มซ้อม" เพื่อโหลดสถานการณ์เข้าห้องซ้อม',
        whenToUse:
          'ใช้ซ้อมหลังเจอข้อโต้แย้งที่ตอบไม่คล่องในห้องประชุมจริง หรือซ้อมอุ่นเครื่องก่อนเข้าพบลูกค้ารายสำคัญในอุตสาหกรรมเดียวกัน',
        outcome:
          'เปิดฉากสนทนาจำลองจากปัญหาจริงที่ทีมเคยเจอ โดย AI สวมบทลูกค้ายิงคำถามกดดันตรงตามเคสทันที',
      },
      {
        pin: 3,
        x: 35,
        y: 74,
        label: 'แถบโหมดซ้อม ("Discovery / Cold Call 15 วิ / พรีเซนต์ตามต้นแบบหัวหน้า") และบทบาทลูกค้า',
        doWhat:
          'สลับเลือกโหมดฝึกที่ต้องการ ("Discovery", "Cold Call 15 วิ" หรือ "พรีเซนต์ตามต้นแบบหัวหน้า") เลือก Persona คู่สนทนาที่ต้องการฝึก ("C-Level / MD", "Manager / VP", "จัดซื้อ" หรือ "Staff / Admin") กดเปิดปุ่ม "เสียงลูกค้า" เพื่อฟังเสียงพูดจำลอง และกด "ตัวช่วยตอบข้อโต้แย้ง" เมื่อต้องการดูแนวทางตอบ',
        whenToUse:
          'ตั้งค่าก่อนเริ่มโต้ตอบในห้องซ้อม เพื่อให้ระดับความยากและมุมมองการต่อรองตรงกับตำแหน่งของลูกค้าจริงที่จะไปพบ',
        outcome:
          'AI ปรับสไตล์การถาม-ตอบตามตำแหน่งคู่สนทนาจริง เช่น C-Level ถามหาความคุ้มค่าและระยะคืนทุน ส่วนจัดซื้อจะเน้นต่อรองราคาและเงื่อนไขสัญญา',
      },
      {
        pin: 4,
        x: 85,
        y: 76,
        label: 'แผง "Live Scorecard" 4 แกน และ "AI Coach (2-Line Feedback)"',
        doWhat:
          'สังเกตแผงคะแนนด้านขวาที่คำนวณสดทุกเทิร์นที่ตอบครบ 4 แกน (Opening & Hook, Discovery คำถาม, Objection รับมือข้อโต้แย้ง, Closing ปิดนัดถัดไป) พร้อมอ่านคำแนะนำ 2 บรรทัดในช่อง "AI Coach (2-Line Feedback)" ด้านล่างเพื่อปรับวิธีตอบในประโยคถัดไปจนกว่าสถานะจะเปลี่ยนเป็น PASS (80+)',
        whenToUse:
          'ติดตามแบบ Real-time ตลอดการซ้อมโต้ตอบทุกประโยค เพื่อแก้ไขจุดผิดพลาดทันทีระหว่างซ้อมแทนการรออ่านสรุปหลังจบ',
        outcome:
          'เมื่อฝึกจนคะแนนแตะ 80+ ระบบจะบันทึกสถิติเข้าโปรไฟล์ใน A8 (/team) และอัปเดตสถานะเป็น PASS บนหน้า A1 Dashboard ทันที',
      },
    ],
    proTip:
      'ก่อนเข้าพบลูกค้ารายใหญ่ แนะนำให้ลองซ้อมโหมด "พรีเซนต์ตามต้นแบบหัวหน้า" คู่กับบทบาท "C-Level / MD" และ "จัดซื้อ" จนคะแนน Live Scorecard แตะ 80+ อย่างน้อย 1 รอบ จะช่วยลดโอกาสหลุดดีลจากคำถามไม่คาดคิดได้มาก',
  },
];

interface PinTheme {
  pinBg: string;
  pinHover: string;
  pinRing: string;
  cardTopBorder: string;
  cardActive: string;
  badgeIdle: string;
  badgeActive: string;
  textAccent: string;
}

const PIN_THEMES: Record<number, PinTheme> = {
  1: {
    pinBg: 'bg-[#1D4ED8]',
    pinHover: 'hover:bg-[#1E40AF]',
    pinRing: 'ring-[#1D4ED8]/40',
    cardTopBorder: 'border-t-4 border-t-[#1D4ED8]',
    cardActive: 'border-[#1D4ED8] bg-[#EFF6FF]/60 ring-2 ring-[#1D4ED8]/25 shadow-md',
    badgeIdle: 'border-blue-200 bg-[#EFF6FF] text-[#1D4ED8]',
    badgeActive: 'bg-[#1D4ED8] text-white',
    textAccent: 'text-[#1D4ED8]',
  },
  2: {
    pinBg: 'bg-[#047857]',
    pinHover: 'hover:bg-[#065F46]',
    pinRing: 'ring-[#047857]/40',
    cardTopBorder: 'border-t-4 border-t-[#047857]',
    cardActive: 'border-[#047857] bg-[#ECFDF5]/60 ring-2 ring-[#047857]/25 shadow-md',
    badgeIdle: 'border-emerald-200 bg-[#ECFDF5] text-[#047857]',
    badgeActive: 'bg-[#047857] text-white',
    textAccent: 'text-[#047857]',
  },
  3: {
    pinBg: 'bg-[#D97706]',
    pinHover: 'hover:bg-[#B45309]',
    pinRing: 'ring-[#D97706]/40',
    cardTopBorder: 'border-t-4 border-t-[#D97706]',
    cardActive: 'border-[#D97706] bg-[#FFFBEB]/70 ring-2 ring-[#D97706]/25 shadow-md',
    badgeIdle: 'border-amber-200 bg-[#FFFBEB] text-[#B45309]',
    badgeActive: 'bg-[#D97706] text-white',
    textAccent: 'text-[#B45309]',
  },
  4: {
    pinBg: 'bg-[#4F46E5]',
    pinHover: 'hover:bg-[#4338CA]',
    pinRing: 'ring-[#4F46E5]/40',
    cardTopBorder: 'border-t-4 border-t-[#4F46E5]',
    cardActive: 'border-[#4F46E5] bg-[#EEF2FF]/65 ring-2 ring-[#4F46E5]/25 shadow-md',
    badgeIdle: 'border-indigo-200 bg-[#EEF2FF] text-[#4F46E5]',
    badgeActive: 'bg-[#4F46E5] text-white',
    textAccent: 'text-[#4F46E5]',
  },
};

const STEP_STAGE_THEMES: Record<string, { bar: string; stepBg: string; agentPill: string; herePill: string; hereText: string }> = {
  'step-01': { bar: 'border-t-4 border-t-[#1D4ED8]', stepBg: 'bg-[#1D4ED8]', agentPill: 'border-blue-200 bg-[#EFF6FF] text-[#1D4ED8]', herePill: 'bg-[#EFF6FF] text-[#1D4ED8]', hereText: 'text-[#1D4ED8]' },
  'step-02': { bar: 'border-t-4 border-t-[#1D4ED8]', stepBg: 'bg-[#1D4ED8]', agentPill: 'border-blue-200 bg-[#EFF6FF] text-[#1D4ED8]', herePill: 'bg-[#EFF6FF] text-[#1D4ED8]', hereText: 'text-[#1D4ED8]' },
  'step-03': { bar: 'border-t-4 border-t-[#047857]', stepBg: 'bg-[#047857]', agentPill: 'border-emerald-200 bg-[#ECFDF5] text-[#047857]', herePill: 'bg-[#ECFDF5] text-[#047857]', hereText: 'text-[#047857]' },
  'step-04': { bar: 'border-t-4 border-t-[#D97706]', stepBg: 'bg-[#D97706]', agentPill: 'border-amber-200 bg-[#FFFBEB] text-[#B45309]', herePill: 'bg-[#FFFBEB] text-[#B45309]', hereText: 'text-[#B45309]' },
  'step-05': { bar: 'border-t-4 border-t-[#047857]', stepBg: 'bg-[#047857]', agentPill: 'border-emerald-200 bg-[#ECFDF5] text-[#047857]', herePill: 'bg-[#ECFDF5] text-[#047857]', hereText: 'text-[#047857]' },
  'step-06': { bar: 'border-t-4 border-t-[#D97706]', stepBg: 'bg-[#D97706]', agentPill: 'border-amber-200 bg-[#FFFBEB] text-[#B45309]', herePill: 'bg-[#FFFBEB] text-[#B45309]', hereText: 'text-[#B45309]' },
  'step-07': { bar: 'border-t-4 border-t-[#4F46E5]', stepBg: 'bg-[#4F46E5]', agentPill: 'border-indigo-200 bg-[#EEF2FF] text-[#4F46E5]', herePill: 'bg-[#EEF2FF] text-[#4F46E5]', hereText: 'text-[#4F46E5]' },
  'step-08': { bar: 'border-t-4 border-t-[#4F46E5]', stepBg: 'bg-[#4F46E5]', agentPill: 'border-indigo-200 bg-[#EEF2FF] text-[#4F46E5]', herePill: 'bg-[#EEF2FF] text-[#4F46E5]', hereText: 'text-[#4F46E5]' },
};

export default function HowToManualPage() {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [activePins, setActivePins] = useState<Record<string, number | null>>(
    {}
  );
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [lightboxPin, setLightboxPin] = useState<number>(1);

  const visibleSteps = useMemo(() => {
    if (roleFilter === 'all') return GUIDE_STEPS;
    return GUIDE_STEPS.filter((step) => step.roles.includes(roleFilter));
  }, [roleFilter]);

  const activeStep =
    lightboxIndex !== null ? GUIDE_STEPS[lightboxIndex] ?? null : null;

  const activeLightboxAction = useMemo(() => {
    if (!activeStep) return null;
    return (
      activeStep.actions.find((action) => action.pin === lightboxPin) ??
      activeStep.actions[0]
    );
  }, [activeStep, lightboxPin]);

  const handleSelectPin = useCallback((stepId: string, pin: number) => {
    setActivePins((prev) => ({
      ...prev,
      [stepId]: prev[stepId] === pin ? null : pin,
    }));
  }, []);

  const openLightbox = useCallback(
    (stepId: string, preferredPin?: number | null) => {
      const idx = GUIDE_STEPS.findIndex((step) => step.id === stepId);
      setLightboxIndex(idx >= 0 ? idx : 0);
      setLightboxPin(preferredPin ?? activePins[stepId] ?? 1);
    },
    [activePins]
  );

  const closeLightbox = useCallback(() => {
    setLightboxIndex(null);
  }, []);

  const showPrevPlate = useCallback(() => {
    setLightboxIndex((prev) =>
      prev === null ? null : (prev - 1 + GUIDE_STEPS.length) % GUIDE_STEPS.length
    );
    setLightboxPin(1);
  }, []);

  const showNextPlate = useCallback(() => {
    setLightboxIndex((prev) =>
      prev === null ? null : (prev + 1) % GUIDE_STEPS.length
    );
    setLightboxPin(1);
  }, []);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeLightbox();
      if (event.key === 'ArrowLeft') showPrevPlate();
      if (event.key === 'ArrowRight') showNextPlate();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [lightboxIndex, closeLightbox, showPrevPlate, showNextPlate]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F8FAFC] text-[#09090B]">
      {/* 1. Sticky Glass-White Top Navigation */}
      <header
        data-print-hide="true"
        className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md print:hidden"
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
          <Link
            href="/welcome"
            className="flex min-w-0 items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40 sm:gap-2.5"
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8] text-white shadow-xs sm:h-8 sm:w-8">
              <Layers className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.6} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[12px] font-semibold tracking-tight text-[#09090B] sm:text-sm">
                Sale AITeamMate · คู่มือการใช้งาน
              </p>
              <p className="hidden truncate text-[11px] text-slate-500 sm:block">
                Interactive Manual v5.2 · A1–A10
              </p>
            </div>
          </Link>

          {/* Desktop Quick-Jump Pills */}
          <nav
            aria-label="ทางลัดขั้นตอนคู่มือ"
            className="hidden items-center gap-1 rounded-full border border-slate-200 bg-slate-50/90 p-1 xl:flex"
          >
            {GUIDE_STEPS.map((step) => (
              <a
                key={step.id}
                href={`#${step.id}`}
                onClick={() => {
                  if (
                    roleFilter !== 'all' &&
                    !step.roles.includes(roleFilter)
                  ) {
                    setRoleFilter('all');
                  }
                }}
                className="rounded-full px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-white hover:text-[#1D4ED8]"
              >
                {step.quickLabel}
              </a>
            ))}
          </nav>

          {/* Action Buttons */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handlePrint}
              aria-label="พิมพ์ / บันทึก PDF"
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 sm:h-9 sm:px-3 sm:text-xs"
            >
              <Printer
                className="h-3.5 w-3.5 shrink-0 text-slate-600"
                strokeWidth={1.6}
              />
              <span className="hidden md:inline">พิมพ์ / บันทึก PDF</span>
              <span className="md:hidden">PDF</span>
            </button>
            <Link
              href="/"
              className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 sm:h-9 sm:px-3 sm:text-xs"
            >
              <Play
                className="hidden h-3.5 w-3.5 shrink-0 text-[#1D4ED8] sm:block"
                strokeWidth={1.6}
              />
              <span className="hidden sm:inline">ลองเล่น Sandbox</span>
              <span className="sm:hidden">Sandbox</span>
            </Link>
            <Link
              href="/login"
              className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-xl bg-[#1D4ED8] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#1E40AF] sm:h-9 sm:px-3.5 sm:text-xs"
            >
              <span>สมัครใช้งานเลย</span>
              <ArrowRight
                className="hidden h-3.5 w-3.5 shrink-0 sm:block"
                strokeWidth={1.6}
              />
            </Link>
          </div>
        </div>

        {/* Tablet & Mobile Horizontal Quick-Jump Strip */}
        <div className="border-t border-slate-200/70 bg-slate-50/90 px-3 py-2 xl:hidden">
          <div className="mx-auto flex max-w-7xl items-center gap-1.5 overflow-x-auto pb-0.5">
            {GUIDE_STEPS.map((step) => (
              <a
                key={step.id}
                href={`#${step.id}`}
                onClick={() => {
                  if (
                    roleFilter !== 'all' &&
                    !step.roles.includes(roleFilter)
                  ) {
                    setRoleFilter('all');
                  }
                }}
                className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#1D4ED8]/40 hover:text-[#1D4ED8]"
              >
                {step.quickLabel}
              </a>
            ))}
          </div>
        </div>
      </header>

      <main>
        {/* 2. Obsidian Hero */}
        <section
          id="overview"
          className="scroll-mt-24 bg-[#09090B] py-10 text-white sm:py-14 lg:py-16"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-3xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1 text-xs font-semibold text-blue-300">
                  <BookOpen className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
                  <span>INTERACTIVE WORKFLOW MANUAL · A1–A10</span>
                </div>
                <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white leading-[1.28] sm:text-4xl sm:leading-[1.2]">
                  คู่มือการใช้งาน Sale AITeamMate v5.2 แบบละเอียดครบทุกหน้า (A1–A10)
                </h1>
                <p className="mt-3 text-sm leading-[1.7] text-zinc-300 sm:text-base">
                  คลิกที่หมุดหมายเลข 1–4 บนภาพหน้าจอจริงหรือการ์ดคำอธิบายด้านล่าง เพื่อดูวิธีใช้งานทีละจุด
                  จังหวะการใช้งานจริงหน้างาน และผลลัพธ์การไหลของข้อมูลทั้งระบบ A1–A10
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#18181B] px-3 py-1.5">
                  <ShieldCheck
                    className="h-3.5 w-3.5 text-emerald-400"
                    strokeWidth={1.6}
                  />
                  Multi-Tenant RLS + PDPA
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#18181B] px-3 py-1.5 tabular-nums">
                  <Layers
                    className="h-3.5 w-3.5 text-blue-400"
                    strokeWidth={1.6}
                  />
                  8 ภาพหน้าจอจริง 2x Retina (2880x1800)
                </span>
              </div>
            </div>

            {/* Interactive Role Filter Pills */}
            <div
              data-print-hide="true"
              className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden"
            >
              <div
                role="tablist"
                aria-label="กรองขั้นตอนตามบทบาทผู้ใช้งาน"
                className="flex flex-wrap items-center gap-2"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={roleFilter === 'all'}
                  onClick={() => setRoleFilter('all')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                    roleFilter === 'all'
                      ? 'bg-[#1D4ED8] text-white shadow-sm'
                      : 'border border-zinc-700 bg-[#18181B] text-zinc-300 hover:border-zinc-500 hover:text-white'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
                  ดูทั้งหมด (8 ขั้นตอน)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={roleFilter === 'rep'}
                  onClick={() => setRoleFilter('rep')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                    roleFilter === 'rep'
                      ? 'bg-[#1D4ED8] text-white shadow-sm'
                      : 'border border-zinc-700 bg-[#18181B] text-zinc-300 hover:border-zinc-500 hover:text-white'
                  }`}
                >
                  <Users className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
                  สำหรับพนักงานขาย (A2–A6)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={roleFilter === 'manager'}
                  onClick={() => setRoleFilter('manager')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                    roleFilter === 'manager'
                      ? 'bg-[#1D4ED8] text-white shadow-sm'
                      : 'border border-zinc-700 bg-[#18181B] text-zinc-300 hover:border-zinc-500 hover:text-white'
                  }`}
                >
                  <ShieldCheck
                    className="h-3.5 w-3.5 shrink-0"
                    strokeWidth={1.6}
                  />
                  สำหรับผู้บริหาร / Manager (A1, A6–A10)
                </button>
              </div>

              <p className="text-xs font-medium text-zinc-400 tabular-nums">
                กำลังแสดง {visibleSteps.length} จาก {GUIDE_STEPS.length} ขั้นตอน
              </p>
            </div>
          </div>
        </section>

        {/* 3. Detailed Step-by-Step Guide Sections */}
        <section className="py-10 sm:py-14">
          <div className="mx-auto max-w-6xl space-y-10 px-4 sm:space-y-12 sm:px-6">
            {visibleSteps.map((step) => {
              const selectedPin = activePins[step.id] ?? null;
              const selectedAction =
                selectedPin !== null
                  ? step.actions.find((a) => a.pin === selectedPin) ?? null
                  : null;
              const stageTheme =
                STEP_STAGE_THEMES[step.id] ?? STEP_STAGE_THEMES['step-01'];

              return (
                <article
                  key={step.id}
                  id={step.id}
                  className={`scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ${stageTheme.bar}`}
                >
                  {/* Step Header + Flow Strip */}
                  <div className="border-b border-slate-200 bg-slate-50/80 p-4 sm:p-6">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold tracking-wide text-white tabular-nums ${stageTheme.stepBg}`}>
                            {step.stepNumber}
                          </span>
                          <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${stageTheme.agentPill}`}>
                            {step.agentBadge}
                          </span>
                        </div>

                        <h2 className="mt-3 text-xl font-semibold tracking-tight text-[#09090B] sm:text-2xl">
                          {step.title}
                        </h2>
                        <p className="mt-1 text-sm text-slate-600">
                          {step.subtitle}
                        </p>
                      </div>

                      <div
                        data-print-hide="true"
                        className="flex flex-wrap items-center gap-2 lg:shrink-0 print:hidden"
                      >
                        <a
                          href={step.image}
                          download={step.downloadName}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
                        >
                          <Download className="h-3.5 w-3.5" strokeWidth={1.6} />
                          ดาวน์โหลดภาพนี้ (PNG)
                        </a>
                        <Link
                          href={step.route}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#09090B] px-4 text-xs font-semibold text-white transition-colors hover:bg-zinc-800"
                        >
                          <span>เปิดหน้านี้ในระบบ</span>
                          <ArrowUpRight
                            className="h-3.5 w-3.5"
                            strokeWidth={1.6}
                          />
                        </Link>
                      </div>
                    </div>

                    {/* Flow Strip */}
                    <div className="mt-4 grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-3 sm:items-center sm:gap-3">
                      <div className="flex items-start gap-2 sm:items-center">
                        <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          เริ่มจาก
                        </span>
                        <span className="text-xs font-medium text-[#09090B]">
                          {step.flow.from}
                        </span>
                      </div>

                      <div className="flex items-start gap-2 sm:items-center">
                        <ArrowRight
                          className="mt-0.5 hidden h-3.5 w-3.5 shrink-0 text-[#1D4ED8] sm:mt-0 sm:block"
                          strokeWidth={1.8}
                        />
                        <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${stageTheme.herePill}`}>
                          ทำหน้านี้
                        </span>
                        <span className={`text-xs font-semibold ${stageTheme.hereText}`}>
                          {step.flow.here}
                        </span>
                      </div>

                      <div className="flex items-start gap-2 sm:items-center">
                        <ArrowRight
                          className="mt-0.5 hidden h-3.5 w-3.5 shrink-0 text-emerald-600 sm:mt-0 sm:block"
                          strokeWidth={1.8}
                        />
                        <span className="shrink-0 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          ส่งต่อไป
                        </span>
                        <span className="text-xs font-medium text-[#09090B]">
                          {step.flow.next}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Clean Full-Width macOS Browser Frame + ONE Detailed 4-Card Explanation Section */}
                  <div className="p-4 sm:p-6">
                    {/* macOS Browser Frame */}
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                      {/* macOS Window Chrome */}
                      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-[#F8FAFC] px-3 py-2 sm:px-4">
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]" />
                          <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]" />
                          <span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />
                        </div>

                        <div className="flex min-w-0 max-w-md flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600">
                          <Lock
                            className="h-3 w-3 shrink-0 text-emerald-600"
                            strokeWidth={1.7}
                          />
                          <span className="truncate">{step.browserUrl}</span>
                        </div>

                        <button
                          type="button"
                          data-print-hide="true"
                          onClick={() => openLightbox(step.id, selectedPin)}
                          aria-label={`ขยายภาพหน้าจอ ${step.title}`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-[#1D4ED8]/40 hover:text-[#1D4ED8] print:hidden"
                        >
                          <ZoomIn className="h-3 w-3" strokeWidth={1.7} />
                          <span className="hidden sm:inline">ขยายเต็มจอ</span>
                        </button>
                      </div>

                      {/* Exact 16:10 (1440x900) Screenshot Stage with Interactive Pins */}
                      <div className="relative aspect-[16/10] w-full bg-white">
                        <button
                          type="button"
                          onClick={() => openLightbox(step.id, selectedPin)}
                          aria-label={`เปิดภาพขยายเต็มจอ ${step.title}`}
                          className="group relative block h-full w-full overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D4ED8]"
                        >
                          <Image
                            src={step.image}
                            alt={`${step.stepNumber}: ${step.title}`}
                            width={2880}
                            height={1800}
                            unoptimized
                            className="block h-full w-full object-contain"
                          />
                          <span
                            data-print-hide="true"
                            className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#09090B]/85 px-2.5 py-1 text-[11px] font-semibold text-white opacity-85 backdrop-blur-sm transition-opacity group-hover:opacity-100 sm:right-3 sm:bottom-3 sm:px-3 sm:py-1.5 sm:text-xs print:hidden"
                          >
                            <ZoomIn
                              className="h-3 w-3 text-blue-400 sm:h-3.5 sm:w-3.5"
                              strokeWidth={1.7}
                            />
                            คลิกขยายภาพเต็มจอ
                          </span>
                        </button>

                        {/* Interactive 4-Color Numbered Pins (1 Blue, 2 Emerald, 3 Amber, 4 Indigo) */}
                        {step.actions.map((action) => {
                          const isActive = selectedPin === action.pin;
                          const pt = PIN_THEMES[action.pin];
                          return (
                            <button
                              key={action.pin}
                              type="button"
                              onClick={() =>
                                handleSelectPin(step.id, action.pin)
                              }
                              aria-label={`จุดที่ ${action.pin}: ${action.label}`}
                              aria-pressed={isActive}
                              style={{
                                left: `${action.x}%`,
                                top: `${action.y}%`,
                              }}
                              className={`absolute z-10 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-[11px] font-bold tabular-nums transition-all duration-150 focus-visible:outline-none focus-visible:ring-4 sm:h-7 sm:w-7 sm:text-xs md:h-8 md:w-8 ${pt.pinRing} ${
                                isActive
                                  ? `scale-125 bg-[#09090B] text-white ring-4 shadow-lg`
                                  : `${pt.pinBg} ${pt.pinHover} text-white shadow-md hover:scale-110`
                              }`}
                            >
                              {action.pin}
                            </button>
                          );
                        })}
                      </div>

                      {/* Browser Frame Bottom Interactive Status Strip */}
                      <div
                        data-print-hide="true"
                        className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs print:hidden"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <MousePointerClick
                            className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]"
                            strokeWidth={1.7}
                          />
                          {selectedAction ? (
                            <p className="truncate font-medium text-[#09090B]">
                              <span className="font-semibold text-[#1D4ED8]">
                                กำลังไฮไลต์จุดที่ {selectedAction.pin}:
                              </span>{' '}
                              {selectedAction.label}
                            </p>
                          ) : (
                            <p className="truncate text-slate-600">
                              คลิกหมุดหมายเลข 1–4 บนภาพ หรือคลิกการ์ดคำอธิบายด้านล่างเพื่อไฮไลต์จุดเชื่อมโยงกัน
                            </p>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {step.actions.map((action) => {
                            const isActive = selectedPin === action.pin;
                            const pt = PIN_THEMES[action.pin];
                            return (
                              <button
                                key={action.pin}
                                type="button"
                                onClick={() =>
                                  handleSelectPin(step.id, action.pin)
                                }
                                aria-label={`เลือกจุดที่ ${action.pin}`}
                                aria-pressed={isActive}
                                className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold tabular-nums transition-all ${
                                  isActive
                                    ? `bg-[#09090B] text-white ring-2 ${pt.pinRing}`
                                    : `${pt.pinBg} text-white opacity-85 hover:opacity-100`
                                }`}
                              >
                                {action.pin}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* ONE Detailed Explanation Section (4 Crisp White Cards 1-4 + Pro Tip) */}
                    <div className="mt-6">
                      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#09090B] sm:text-base">
                          คำอธิบายการใช้งานทีละจุดอย่างละเอียด (ตรงตามหมุด 1–4 บนภาพ)
                        </h3>
                        <span className="text-xs font-medium text-slate-500">
                          {step.routeLabel}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {step.actions.map((action) => {
                          const isActive = selectedPin === action.pin;
                          const pt = PIN_THEMES[action.pin];

                          return (
                            <div
                              key={action.pin}
                              onClick={() =>
                                handleSelectPin(step.id, action.pin)
                              }
                              className={`flex cursor-pointer break-inside-avoid flex-col justify-between rounded-xl border p-4 transition-all duration-150 sm:p-5 ${pt.cardTopBorder} ${
                                isActive
                                  ? pt.cardActive
                                  : 'border-slate-200 bg-white shadow-2xs hover:border-slate-300 hover:shadow-md'
                              }`}
                            >
                              <div>
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex min-w-0 items-start gap-3">
                                    <button
                                      type="button"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        handleSelectPin(step.id, action.pin);
                                      }}
                                      aria-label={`ไฮไลต์จุดที่ ${action.pin} บนภาพ`}
                                      aria-pressed={isActive}
                                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums transition-all ${
                                        isActive
                                          ? `bg-[#09090B] text-white ring-2 ${pt.pinRing}`
                                          : `${pt.pinBg} text-white`
                                      }`}
                                    >
                                      {action.pin}
                                    </button>
                                    <h4 className="pt-0.5 text-[15px] font-semibold leading-snug text-[#09090B]">
                                      {action.label}
                                    </h4>
                                  </div>

                                  <span
                                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                                      isActive
                                        ? `${pt.badgeActive} border-transparent`
                                        : pt.badgeIdle
                                    }`}
                                  >
                                    {isActive
                                      ? `กำลังดูจุดที่ ${action.pin}`
                                      : `จุดที่ ${action.pin}`}
                                  </span>
                                </div>

                                {/* ต้องทำอะไร (ละเอียด) */}
                                <div className="mt-3.5">
                                  <p className={`text-[11px] font-bold tracking-wide uppercase ${pt.textAccent}`}>
                                    ต้องทำอะไร (ละเอียด):
                                  </p>
                                  <p className="mt-1.5 text-[13px] leading-[1.75] text-slate-800 sm:text-sm">
                                    {action.doWhat}
                                  </p>
                                </div>

                                {/* ใช้เมื่อไหร่ */}
                                <div className="mt-3.5 flex items-start gap-2 rounded-lg border border-amber-200/80 bg-[#FFFBEB]/85 px-3 py-2.5 text-xs leading-relaxed text-amber-950 sm:text-[13px]">
                                  <Clock
                                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]"
                                    strokeWidth={1.8}
                                  />
                                  <span>
                                    <strong className="font-semibold text-[#B45309]">
                                      ใช้เมื่อไหร่:{' '}
                                    </strong>
                                    {action.whenToUse}
                                  </span>
                                </div>
                              </div>

                              {/* ผลลัพธ์ / ข้อมูลไหลไปต่อ */}
                              <div className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-200/80 bg-[#ECFDF5]/85 px-3 py-2.5 text-xs leading-relaxed text-emerald-950 sm:text-[13px]">
                                <CheckCircle2
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#047857]"
                                  strokeWidth={1.8}
                                />
                                <span>
                                  <strong className="font-semibold text-[#047857]">
                                    ผลลัพธ์ / ข้อมูลไหลไปต่อ:{' '}
                                  </strong>
                                  {action.outcome}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Pro Tip Box */}
                    <div className="mt-5 flex break-inside-avoid items-start gap-3 rounded-xl border border-amber-200/80 bg-amber-50/70 p-4">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                        <Lightbulb className="h-4 w-4" strokeWidth={1.7} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-amber-900 sm:text-sm">
                          เคล็ดลับหน้างานจริง (Pro Tip)
                        </p>
                        <p className="mt-1 text-xs leading-[1.68] text-amber-950/85 sm:text-[13px]">
                          {step.proTip}
                        </p>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* 4. Bottom Dark CTA Footer */}
        <section className="bg-[#09090B] py-12 text-white sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="rounded-2xl border border-[#27272A] bg-[#18181B] p-6 sm:p-10">
              <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="max-w-2xl">
                  <p className="text-xs font-semibold tracking-wider text-blue-400 uppercase">
                    READY TO LAUNCH · SALE AITEAMMATE v5.2
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white leading-[1.3] sm:text-3xl">
                    พร้อมเริ่มใช้งานจริงหรือยัง?
                  </h2>
                  <p className="mt-2.5 text-sm leading-[1.65] text-zinc-300">
                    เปิด Workspace ขององค์กรคุณแล้วอัปโหลดโบรชัวร์เข้าคลัง KB ได้ใน 5 นาที
                    หรือลองทดสอบทุกหน้า A1–A10 ในโหมด Demo Sandbox ก่อนตัดสินใจ
                  </p>
                </div>

                <div
                  data-print-hide="true"
                  className="flex flex-col gap-3 sm:flex-row lg:shrink-0 print:hidden"
                >
                  <Link
                    href="/login"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF]"
                  >
                    สมัครใช้งานเลย
                    <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={1.6} />
                  </Link>
                  <Link
                    href="/"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-[#09090B] px-5 text-sm font-semibold text-white transition-colors hover:border-zinc-500"
                  >
                    <Play
                      className="h-4 w-4 shrink-0 text-blue-400"
                      strokeWidth={1.6}
                    />
                    ลองเล่น Sandbox
                  </Link>
                </div>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-[#27272A] pt-6 text-xs text-zinc-300">
                <span className="inline-flex items-center gap-2 font-medium">
                  <Lock
                    className="h-4 w-4 shrink-0 text-emerald-400"
                    strokeWidth={1.6}
                  />
                  Multi-Tenant RLS แยกข้อมูลทุกองค์กร
                </span>
                <span className="inline-flex items-center gap-2 font-medium">
                  <ShieldCheck
                    className="h-4 w-4 shrink-0 text-blue-400"
                    strokeWidth={1.6}
                  />
                  PDPA Safe ลบไฟล์เสียงชั่วคราวหลังถอดเสียงทันที
                </span>
                <span className="inline-flex items-center gap-2 font-medium">
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-zinc-400"
                    strokeWidth={1.6}
                  />
                  พิมพ์หรือบันทึกคู่มือนี้เป็น PDF ได้ทันที
                </span>
              </div>
            </div>

            <footer className="mt-8 flex flex-col items-start justify-between gap-4 border-t border-zinc-800/80 pt-6 text-xs text-zinc-400 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2.5 text-zinc-300">
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#1D4ED8] text-white">
                  <Layers className="h-3.5 w-3.5" strokeWidth={1.6} />
                </div>
                <span className="font-semibold text-white">Sale AITeamMate</span>
                <span className="text-zinc-500">· คู่มือการใช้งาน v5.2</span>
              </div>

              <div
                data-print-hide="true"
                className="flex flex-wrap items-center gap-5 print:hidden"
              >
                <Link
                  href="/welcome"
                  className="transition-colors hover:text-zinc-200"
                >
                  หน้าแนะนำระบบ (/welcome)
                </Link>
                <Link href="/" className="transition-colors hover:text-zinc-200">
                  Demo Sandbox
                </Link>
                <Link
                  href="/login"
                  className="transition-colors hover:text-zinc-200"
                >
                  เข้าสู่ระบบ / สมัครใช้งาน
                </Link>
              </div>
            </footer>
          </div>
        </section>
      </main>

      {/* 5. Fullscreen Image Lightbox Modal with Interactive Pins */}
      {activeStep && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeStep.title}
          data-print-hide="true"
          onClick={closeLightbox}
          className="fixed inset-0 z-50 flex flex-col bg-black/95 p-3 backdrop-blur-md sm:p-5 print:hidden"
        >
          {/* Top Bar */}
          <div
            onClick={(event) => event.stopPropagation()}
            className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/90 px-3 py-2 text-white sm:px-4"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="shrink-0 rounded-md bg-[#1D4ED8] px-2 py-0.5 text-[11px] font-semibold">
                {activeStep.stepNumber} · {activeStep.agentBadge}
              </span>
              <p className="truncate text-xs font-medium text-zinc-200 sm:text-sm">
                {activeStep.title}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="hidden text-xs font-medium text-zinc-400 tabular-nums sm:inline">
                {(lightboxIndex ?? 0) + 1} / {GUIDE_STEPS.length}
              </span>
              <a
                href={activeStep.image}
                download={activeStep.downloadName}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF]"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.6} />
                <span className="hidden sm:inline">ดาวน์โหลด PNG</span>
              </a>
              <button
                type="button"
                onClick={closeLightbox}
                aria-label="ปิดหน้าต่างขยายภาพ"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 transition-colors hover:border-zinc-500 hover:text-white"
              >
                <X className="h-4 w-4" strokeWidth={1.8} />
              </button>
            </div>
          </div>

          {/* Image Stage with Prev/Next & 16:10 Exact Pin Overlay */}
          <div
            onClick={(event) => event.stopPropagation()}
            className="relative mx-auto mt-3 flex min-h-0 w-full max-w-7xl flex-1 items-center justify-center"
          >
            <button
              type="button"
              onClick={showPrevPlate}
              aria-label="ภาพก่อนหน้า"
              className="absolute left-1 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/75 text-white transition-colors hover:bg-black sm:left-3 sm:h-11 sm:w-11"
            >
              <ChevronLeft className="h-5 w-5" strokeWidth={1.8} />
            </button>

            <div className="relative aspect-[16/10] w-[min(100%,calc((100dvh-14.5rem)*1.6))] max-w-full rounded-xl border border-zinc-800 bg-white shadow-2xl">
              <Image
                src={activeStep.image}
                alt={activeStep.title}
                width={2880}
                height={1800}
                unoptimized
                className="block h-full w-full rounded-xl object-contain"
              />

              {activeStep.actions.map((action) => {
                const isPinSelected = lightboxPin === action.pin;
                const pt = PIN_THEMES[action.pin];
                return (
                  <button
                    key={action.pin}
                    type="button"
                    onClick={() => setLightboxPin(action.pin)}
                    aria-label={`ดูคำอธิบายจุดที่ ${action.pin}: ${action.label}`}
                    aria-pressed={isPinSelected}
                    style={{
                      left: `${action.x}%`,
                      top: `${action.y}%`,
                    }}
                    className={`absolute z-10 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-[11px] font-bold tabular-nums transition-all duration-150 sm:h-8 sm:w-8 sm:text-xs ${pt.pinRing} ${
                      isPinSelected
                        ? 'scale-125 bg-[#09090B] text-white ring-4 shadow-lg'
                        : `${pt.pinBg} ${pt.pinHover} text-white shadow-md hover:scale-110`
                    }`}
                  >
                    {action.pin}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={showNextPlate}
              aria-label="ภาพถัดไป"
              className="absolute right-1 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/75 text-white transition-colors hover:bg-black sm:right-3 sm:h-11 sm:w-11"
            >
              <ChevronRight className="h-5 w-5" strokeWidth={1.8} />
            </button>
          </div>

          {/* Lightbox Bottom Active Pin Inspector Bar */}
          {activeLightboxAction && (
            <div
              onClick={(event) => event.stopPropagation()}
              className="mx-auto mt-3 flex w-full max-w-7xl flex-col gap-2 rounded-xl border border-zinc-800 bg-zinc-950/95 px-3.5 py-2.5 text-white sm:flex-row sm:items-center sm:justify-between sm:px-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-[11px] font-bold tabular-nums">
                    {activeLightboxAction.pin}
                  </span>
                  <p className="truncate text-xs font-semibold text-white sm:text-sm">
                    {activeLightboxAction.label}
                  </p>
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-zinc-300 sm:text-xs">
                  {activeLightboxAction.doWhat}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {activeStep.actions.map((action) => (
                  <button
                    key={action.pin}
                    type="button"
                    onClick={() => setLightboxPin(action.pin)}
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold tabular-nums transition-colors ${
                      lightboxPin === action.pin
                        ? 'bg-[#1D4ED8] text-white'
                        : 'border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500 hover:text-white'
                    }`}
                  >
                    {action.pin}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
