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
  Download,
  Layers,
  Lightbulb,
  Lock,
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
  label: string;
  instruction: string;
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

interface LightboxPlate {
  id: string;
  badge: string;
  title: string;
  image: string;
  downloadName: string;
}

const OVERVIEW_PLATE: LightboxPlate = {
  id: 'overview',
  badge: 'MASTER WORKFLOW · A1 → A10',
  title: 'แผนผังการทำงานจริงครบทั้ง 8 หน้า (A1 → A10)',
  image: '/manual/00-workflow-overview-map.png',
  downloadName: '00-workflow-overview-map.png',
};

const GUIDE_STEPS: GuideStep[] = [
  {
    id: 'step-01',
    stepNumber: 'STEP 01',
    quickLabel: 'A1',
    agentBadge: 'A1 · COMMAND',
    title: 'Dashboard พัฒนาเซลล์ (A1)',
    subtitle: 'ดูสุขภาพทีมขายทั้งบริษัทใน 10 วินาที',
    route: '/',
    routeLabel: 'เปิดหน้า Dashboard (A1)',
    image: '/manual/01-a1-dashboard-guide.png',
    downloadName: '01-a1-dashboard-guide.png',
    roles: ['manager'],
    flow: {
      from: 'เปิดแอปทุกเช้า',
      here: 'เช็กคะแนนทีม & ดีลในมือ',
      next: 'กดไปอัดเสียง A4 หรือโค้ชทีม A8',
    },
    actions: [
      {
        pin: 1,
        label: 'ปุ่ม บันทึกประชุม (Hub) & สวิตช์ A5',
        instruction:
          'กดเพื่อเข้าหน้า A4 อัดเสียงประชุมได้ทันที หรือเปิดสวิตช์ "แสดง CRM Pipeline (A5 Add-on)" หากบริษัทยังไม่มีระบบ CRM เดิม',
        outcome:
          'ข้อมูลไหลไปหน้า A4 /record หรือเปิดแสดงการ์ดมูลค่า Pipeline บนหน้าแรก',
      },
      {
        pin: 2,
        label: '4 การ์ด KPI ผลงานจริง',
        instruction:
          'ตรวจสอบคะแนนทักษะเฉลี่ยทีม (เช่น 73/100), มูลค่า Pipeline ในมือ, จำนวนบันทึกคอล A4 จริง และจำนวนคนที่พร้อมลงสนาม',
        outcome:
          'ตัวเลข KPI อัปเดตสดอัตโนมัติทุกครั้งที่มีบันทึกประชุม A4 ใหม่เข้าสู่ระบบ',
      },
      {
        pin: 3,
        label: 'ตารางสรุปผลงานทีม & ปุ่มโค้ช 1:1',
        instruction:
          'ตรวจจุดอ่อนรายบุคคล (Closing / Objection / Discovery) พร้อมสถานะ PASS หรือ NEEDS DRILL ครบทุกคนในทีม',
        outcome:
          'กดปุ่ม "โค้ช 1:1" เพื่อส่งตรงเข้าแผนโค้ช A8 เฉพาะตัวของพนักงานขายคนนั้น',
      },
      {
        pin: 4,
        label: 'แถบตั้งค่า KB & คู่มือหน้านี้',
        instruction:
          'กด "KB 0%" เพื่ออัปโหลดไฟล์ PDF โบรชัวร์และใบราคาเข้าคลังความรู้ และกด "? คู่มือหน้านี้" เพื่อดูวิธีใช้งานด่วน',
        outcome:
          'ข้อมูลสินค้าและราคาใน KB จะถูกป้อนให้ A2, A3, A8 และ A10 ใช้อ้างอิงอัตโนมัติ',
      },
    ],
    proTip:
      'วันแรกที่เริ่มตั้งค่าบริษัท ให้กดปุ่ม KB ด้านบนเพื่ออัปโหลดโบรชัวร์หรือใบราคา PDF ก่อน 1 ครั้ง เพื่อให้ Agent ทุกตัวรู้จักสินค้า ราคา และจุดขายจริงของบริษัทคุณทันที',
  },
  {
    id: 'step-02',
    stepNumber: 'STEP 02',
    quickLabel: 'A2',
    agentBadge: 'A2 · FIRST MEETING',
    title: 'เตรียมก่อนพบลูกค้า (A2)',
    subtitle: 'วิจัยบริษัท & สร้างบรีฟ 1 หน้าก่อนเข้าพบ',
    route: '/prep',
    routeLabel: 'เปิดหน้าเตรียมพบลูกค้า (A2)',
    image: '/manual/02-a2-prep-guide.png',
    downloadName: '02-a2-prep-guide.png',
    roles: ['rep'],
    flow: {
      from: 'ก่อนเข้าพบลูกค้า 10 นาที',
      here: 'ใส่ชื่อบริษัท / เว็บ / แชท',
      next: 'ได้ Pre-Meeting Brief -> ไป A4 อัดเสียง',
    },
    actions: [
      {
        pin: 1,
        label: 'แท็บ Research (A2) / Match (A3)',
        instruction:
          'สลับระหว่างโหมดวิจัยข้อมูลลูกค้า (A2) และโหมดจับคู่สินค้า/เคสตัวอย่างจากคลัง KB (A3) พร้อมเลือก "ดีลที่ผูก"',
        outcome:
          'เชื่อมโยงข้อมูลบริษัทลูกค้าเข้ากับสินค้าของบริษัทและดีลใน CRM ได้ทันที',
      },
      {
        pin: 2,
        label: 'กรอกชื่อบริษัท เว็บไซต์ หรือวางแชท LINE',
        instruction:
          'ระบุชื่อบริษัทลูกค้า URL เว็บไซต์/Fanpage หรือก๊อปข้อความที่ลูกค้าทักมาก่อนนัดหมายลงในช่องกรอกด้านซ้าย',
        outcome:
          'AI แยกป้ายกำกับข้อเท็จจริงออกจากข้อสันนิษฐานให้ชัดเจน ป้องกันการเดาข้อมูลผิด',
      },
      {
        pin: 3,
        label: 'ปุ่ม สร้าง Pre-Meeting Brief (A2)',
        instruction:
          'กดเพื่อให้ AI สรุปโปรไฟล์บริษัทลูกค้า ปัญหาที่คาดว่าจะพบ และชุดคำถามเปิดบทสนทนาครบใน 1 หน้า',
        outcome:
          'แสดงบรีฟพร้อมใช้งานทางฝั่งขวา สามารถคัดลอกหรือพิมพ์พกเข้าห้องประชุมได้ทันที',
      },
      {
        pin: 4,
        label: 'ปุ่ม Generate Intel (ดึงเว็บ/เพจสด)',
        instruction:
          'กดให้ระบบช่วยดึงข้อมูลจริงจากหน้าเว็บไซต์หรือ Fanpage URL ของลูกค้ามาประกอบการวิเคราะห์เพิ่มเติม',
        outcome:
          'เติมข้อมูลเชิงลึกลงใน Pre-Meeting Brief โดยไม่ต้องเสียเวลานั่งค้นเองหลายหน้าจอ',
      },
    ],
    proTip:
      'แม้ลูกค้ายังไม่มีเว็บไซต์ ก็สามารถคัดลอกบทสนทนาแชท LINE ที่ลูกค้าทักมาสอบถามเบื้องต้นวางลงในช่องโน้ตได้ ระบบจะช่วยสรุปประเด็นสำคัญและคำถามเจาะความต้องการให้ทันที',
  },
  {
    id: 'step-03',
    stepNumber: 'STEP 03',
    quickLabel: 'A4',
    agentBadge: 'A4 · CORE HUB',
    title: 'บันทึกประชุม Hub (A4)',
    subtitle: 'หัวใจของระบบ อัดครั้งเดียวไหลครบ A5–A10',
    route: '/record',
    routeLabel: 'เปิดหน้าบันทึกประชุม (A4)',
    image: '/manual/03-a4-record-hub-guide.png',
    downloadName: '03-a4-record-hub-guide.png',
    roles: ['rep'],
    flow: {
      from: 'ระหว่าง / หลังประชุมเสร็จ',
      here: 'อัดเสียง / อัปโหลด / วางแชท',
      next: 'สร้าง MoM + ร่าง A5 + คะแนนโค้ช A8',
    },
    actions: [
      {
        pin: 1,
        label: 'ติ๊กยืนยันความยินยอม PDPA',
        instruction:
          'ติ๊กกล่อง "ความยินยอม PDPA ก่อนใช้เสียง" ด้านบนทุกครั้งก่อนเริ่มอัดเสียงหรืออัปโหลดไฟล์ เพื่อให้สอดคล้องตามกฎหมาย PDPA',
        outcome:
          'ระบบจะลบไฟล์เสียงชั่วคราวทิ้งอัตโนมัติทันทีหลังจากถอดข้อความเสร็จสมบูรณ์',
      },
      {
        pin: 2,
        label: 'เลือกประเภทการนัด & ผูกดีล CRM',
        instruction:
          'ระบุประเภทเป็น First Meeting (สำรวจปัญหา) หรือ Proposal Meeting (เสนอราคา) พร้อมเลือกชื่อเซลส์และดีลที่ผูก',
        outcome:
          'กำหนดเกณฑ์ให้คะแนน AI ที่ตรงบริบทการคุย และเชื่อมข้อมูลเข้าดีลเป้าหมายอัตโนมัติ',
      },
      {
        pin: 3,
        label: 'เลือก 3 ช่องทาง: แชท / อัปโหลดเสียง / ไมค์สด',
        instruction:
          'วางข้อความแชท LINE, อัปโหลดไฟล์เสียง (MP3/M4A สูงสุด 25MB) หรือกดปุ่มอัดเสียงจากไมค์สดบนเบราว์เซอร์ได้ทันที',
        outcome:
          'ระบบถอดเสียงภาษาไทยและอังกฤษเป็นข้อความพร้อมวิเคราะห์สรุปอย่างแม่นยำ',
      },
      {
        pin: 4,
        label: 'ปุ่ม วิเคราะห์ข้อความเป็น MoM',
        instruction:
          'กดเพื่อสรุปรายงานการประชุม (MoM), สกัดข้อโต้แย้งของลูกค้า, ให้คะแนนทักษะ 4 แกน และสร้าง Next Steps',
        outcome:
          'ส่งร่างอัปเดตเข้า A5 รออนุมัติ พร้อมกระจายข้อมูลไปยัง A3, A6, A7, A8 และ A10 ครบทั้งระบบ',
      },
    ],
    proTip:
      'ก่อนวางข้อความแชทจากลูกค้า แนะนำให้ปกปิดข้อมูลอ่อนไหว เช่น เลขบัตรประชาชนหรือเลขบัญชีธนาคาร เพื่อความปลอดภัยสูงสุดตามมาตรฐาน PDPA',
  },
  {
    id: 'step-04',
    stepNumber: 'STEP 04',
    quickLabel: 'A3',
    agentBadge: 'A3 · PROPOSAL',
    title: 'Proposal & ใบเสนอราคา (A3)',
    subtitle: 'จับคู่แพ็กเกจอัตโนมัติ & ส่งลิงก์นับยอดดู',
    route: '/proposals',
    routeLabel: 'เปิดหน้าใบเสนอราคา (A3)',
    image: '/manual/04-a3-proposals-guide.png',
    downloadName: '04-a3-proposals-guide.png',
    roles: ['rep'],
    flow: {
      from: 'ได้ความต้องการจาก A4',
      here: 'เลือกแพ็กเกจ & ตรวจใบเสนอราคา',
      next: 'ส่งลิงก์ /q/ ให้ลูกค้า -> ติดตามใน A6',
    },
    actions: [
      {
        pin: 1,
        label: 'Auto-Match (Zero-input)',
        instruction:
          'AI ดึงข้อมูลปัญหาจากบันทึกประชุม A4 และคลัง KB มาคำนวณคะแนนความเหมาะสม พร้อมแนะนำแพ็กเกจ 3 ระดับที่ตรงโจทย์ลูกค้าที่สุด',
        outcome:
          'ลดเวลาการนั่งพิมพ์สเปกและร่างข้อความเสนอขายใหม่ตั้งแต่ศูนย์',
      },
      {
        pin: 2,
        label: 'ปุ่ม เลือกแพ็กเกจนี้ & Case Study อ้างอิง',
        instruction:
          'คลิกเลือกแพ็กเกจที่ AI แนะนำ พร้อมตรวจสอบ Case Study ที่ตรงอุตสาหกรรมลูกค้าเพื่อใช้อ้างอิงเพิ่มความน่าเชื่อถือ',
        outcome:
          'อัปเดตตัวเลขงบประมาณ เงื่อนไข และรายละเอียดทั้งหมดลงในร่างใบเสนอราคาทันที',
      },
      {
        pin: 3,
        label: 'ร่างใบเสนอราคา & บทสรุปผู้บริหาร',
        instruction:
          'ตรวจสอบเลขที่ใบเสนอราคา (QT-2026-xxxx), บทสรุปผู้บริหาร (Executive Summary), ประเด็นปัญหาที่แก้ไข และทางเลือก 3 ระดับ',
        outcome:
          'ได้เอกสารพร้อมส่งออก PDF หรือสร้างลิงก์ใบเสนอราคาออนไลน์ /q/ ที่นับยอดเปิดอ่านได้',
      },
      {
        pin: 4,
        label: 'เลือกดีลจาก Pipeline CRM',
        instruction:
          'สลับดูหรือสร้างใบเสนอราคาสำหรับดีลอื่นใน Pipeline ได้ทันที พร้อมระบบ Margin Guard ช่วยเตือนเมื่อส่วนลดเกินกรอบที่กำหนด',
        outcome:
          'บันทึกประวัติใบเสนอราคาผูกเข้ากับดีลใน CRM อัตโนมัติ ไม่ตกหล่นเวลาติดตาม',
      },
    ],
    proTip:
      'ส่งลิงก์ใบเสนอราคาออนไลน์ /q/ ควบคู่กับไฟล์ PDF ให้ลูกค้า เพื่อให้ทีมขายรู้ว่าลูกค้าเปิดอ่านใบเสนอราคาเมื่อไหร่และวางแผนโทรติดตามได้แม่นยำ',
  },
  {
    id: 'step-05',
    stepNumber: 'STEP 05',
    quickLabel: 'A5',
    agentBadge: 'A5 · AUTO-CRM & SYNC',
    title: 'Auto-CRM & เชื่อม Salesforce/Make.com (A5)',
    subtitle: 'ซิงก์ดีลไม่ต้องคีย์มือ',
    route: '/crm',
    routeLabel: 'เปิดหน้า Auto-CRM (A5)',
    image: '/manual/05-a5-crm-webhook-guide.png',
    downloadName: '05-a5-crm-webhook-guide.png',
    roles: ['rep'],
    flow: {
      from: 'A4 ส่งร่างอัปเดตเข้ามา',
      here: 'อนุมัติร่าง A5 & กดส่ง Webhook',
      next: 'เข้า Salesforce / HubSpot / Sheets',
    },
    actions: [
      {
        pin: 1,
        label: 'เลือกโหมด Companion หรือ Native Google Sheet',
        instruction:
          'เลือก Companion (มี CRM แล้ว) หากองค์กรใช้ Salesforce หรือ HubSpot อยู่แล้ว หรือเลือก Native Google Sheet สำหรับทีม SME',
        outcome:
          'ปรับหน้าจอและขั้นตอนการซิงก์ให้สอดคล้องกับเครื่องมือที่ทีมใช้งานจริงโดยไม่ทับซ้อน',
      },
      {
        pin: 2,
        label: 'ปุ่ม ดาวน์โหลด Make.com Blueprint (.json)',
        instruction:
          'ดาวน์โหลดไฟล์ Blueprint ไป Import เข้า Make.com แล้วนำ Webhook URL และ Signing Secret มาวางในช่องตั้งค่า',
        outcome:
          'กด "ส่งข้อมูลดีล & MoM ไปยัง CRM Webhook" เพื่อยิงข้อมูลเข้า Salesforce / HubSpot / Sheets ทันที',
      },
      {
        pin: 3,
        label: 'ปุ่ม เปิดร่าง A5 รออนุมัติ (Human-in-the-Loop)',
        instruction:
          'ตรวจสอบ Diff การเปลี่ยน Stage, มูลค่าดีล และ BANT ที่ AI สกัดมาจากบันทึกประชุม A4 ก่อนกดปุ่มยืนยันอนุมัติ',
        outcome:
          'อัปเดตสถานะดีลแม่นยำ 100% ป้องกันข้อมูลผิดพลาดไหลเข้าสู่ CRM หลักของบริษัท',
      },
      {
        pin: 4,
        label: 'แถบกรอง Hot/Warm/Cold & สลับตาราง/Kanban',
        instruction:
          'กรองดีลร้อนที่ต้องรีบปิดการขาย สลับมุมมองระหว่างตารางกับบอร์ด Kanban รวมถึงนำเข้า/ส่งออกไฟล์ CSV ได้ในคลิกเดียว',
        outcome:
          'บริหารจัดการ Pipeline และตรวจสอบอายุ BANT ของทุกดีลจบครบในหน้าเดียว',
      },
    ],
    proTip:
      'ควรตั้งค่า Signing Secret (HMAC-SHA256) ก่อนเปิดใช้งาน Outbound Webhook เสมอ เพื่อยืนยันลายเซ็นความปลอดภัยก่อนรับข้อมูลเข้า Make.com, Zapier หรือ n8n',
  },
  {
    id: 'step-06',
    stepNumber: 'STEP 06',
    quickLabel: 'A6-9',
    agentBadge: 'A6 · A7 · A9 INSIGHTS',
    title: 'ติดตามลูกค้า & วิเคราะห์ธุรกิจ (A6 · A7 · A9)',
    subtitle: 'รู้ทันสาเหตุชนะ–แพ้',
    route: '/insights',
    routeLabel: 'เปิดหน้า Insights (A6·A7·A9)',
    image: '/manual/06-a6-a7-a9-insights-guide.png',
    downloadName: '06-a6-a7-a9-insights-guide.png',
    roles: ['rep', 'manager'],
    flow: {
      from: 'สะสมข้อมูลประชุม A4 ครบ >= 3 ดีล',
      here: 'ดู Win/Loss, สรุป 1 หน้า & 4 มิติ',
      next: 'ปรับกลยุทธ์สินค้า/ราคา & โค้ชทีม A8',
    },
    actions: [
      {
        pin: 1,
        label: '3 แท็บหลัก: A6 Win/Loss · A7 สรุป 1 หน้า · A9 ธุรกิจ 4 มิติ',
        instruction:
          'สลับดูเหตุผลปิดได้/หลุดดีล (A6), สรุปประวัติดีลลูกค้า 1 หน้าก่อนโทรติดตาม (A7) และที่ปรึกษาธุรกิจ 4 มิติ (A9)',
        outcome:
          'ผู้บริหารและทีมขายมองเห็นข้อมูลชุดเดียวกันจากหลักฐานจริงในห้องประชุม',
      },
      {
        pin: 2,
        label: 'ตัวกรองช่วงเวลา, Stage และสถานะ Won/Lost',
        instruction:
          'กรองช่วงเวลา 7 / 30 / 90 วัน, แยกตาม Stage หรือพิมพ์ค้นหาชื่อบริษัทและข้อโต้แย้งที่ลูกค้าพูดถึงบ่อย',
        outcome:
          'เจาะลึกปัญหาเฉพาะกลุ่มลูกค้าและแต่ละช่วงการขายได้อย่างตรงจุด',
      },
      {
        pin: 3,
        label: 'สรุปอัตราชนะ (Won vs Lost) ที่มีหลักฐานยืนยัน',
        instruction:
          'เปรียบเทียบมูลค่าดีลที่ปิดได้กับดีลที่หลุดไป พร้อมระบบ Honesty Guard ที่ตรวจสอบว่าต้องมีหลักฐานจริงอย่างน้อย n >= 3',
        outcome:
          'วัดผลลัพธ์จากข้อมูลการสนทนาจริงในห้องประชุม ไม่ใช่การคาดเดาหรือความรู้สึก',
      },
      {
        pin: 4,
        label: 'ปัจจัยหนุนปิดได้ vs สาเหตุหลักที่หลุดดีล',
        instruction:
          'AI แยกประเด็นที่ทำให้ชนะและสาเหตุหลักที่หลุดดีล พร้อมแนบเลขที่บันทึกประชุม A4 ให้คลิกย้อนตรวจต้นทางได้',
        outcome:
          'นำหลักฐานจริงไปปรับสคริปต์ขาย โปรโมชัน และส่งเป็นโจทย์ซ้อมใน A10 ต่อทันที',
      },
    ],
    proTip:
      'ระบบ A6 และ A9 มี Honesty Guard คอยบังคับให้สรุปจากบันทึกประชุม A4 อย่างน้อย 3 ดีลขึ้นไป ยิ่งทีมบันทึกประชุม A4 สม่ำเสมอ คำแนะนำเรื่องราคาและโปรโมชันยิ่งเฉียบคม',
  },
  {
    id: 'step-07',
    stepNumber: 'STEP 07',
    quickLabel: 'A8',
    agentBadge: 'A8 · MANAGER COACH',
    title: 'โค้ชทีมขาย 30-60-90 & Shadow Learning (A8)',
    subtitle: 'สอนสไตล์หัวหน้าให้ AI',
    route: '/team',
    routeLabel: 'เปิดหน้าโค้ชทีม (A8)',
    image: '/manual/07-a8-team-shadow-guide.png',
    downloadName: '07-a8-team-shadow-guide.png',
    roles: ['manager'],
    flow: {
      from: 'หัวหน้าทีมขาย / Manager',
      here: 'เชิญทีม + ป้อนสไตล์การโค้ช (Shadow)',
      next: 'AI นำไปสร้างแผน 30-60-90 & โจทย์ A10',
    },
    actions: [
      {
        pin: 1,
        label: 'จัดการสมาชิกทีม & ลิงก์คำเชิญ (/invite)',
        instruction:
          'เข้าสู่ระบบ Cloud Workspace เพื่อสร้างลิงก์เชิญพนักงานขายจริงและกำหนดบทบาท Manager หรือ Sales Rep',
        outcome:
          'ทีมขายทุกคนเข้ามาทำงานและสะสมคะแนนพัฒนาทักษะใน Workspace เดียวกันอย่างปลอดภัย',
      },
      {
        pin: 2,
        label: 'หัวข้อตัวอย่างด่วน (รับมือราคา / เปิดการขาย)',
        instruction:
          'คลิกเลือกหัวข้อตัวอย่าง เช่น "รับมือขอลดราคา", "เปิดการขาย B2B" หรือ "ปิดการขายรอบ Proposal" เพื่อเริ่มสอน AI ได้รวดเร็ว',
        outcome:
          'ลดเวลาในการเขียน Playbook และวางกรอบการตอบคำถามเฉพาะของบริษัท',
      },
      {
        pin: 3,
        label: 'ช่องบันทึกสไตล์การโค้ชจริงของ Sales Manager',
        instruction:
          'พิมพ์หรือวางคำพูดปิดการขาย สูตรรับมือข้อโต้แย้ง รวมถึงสิ่งที่ห้ามพูดกับลูกค้าในสไตล์เฉพาะตัวของหัวหน้าทีม',
        outcome:
          'AI จดจำ DNA การขายแบบฉบับขององค์กรคุณไว้ใช้สอนทีมงานอย่างต่อเนื่อง',
      },
      {
        pin: 4,
        label: 'ปุ่ม บันทึกให้ AI เรียนรู้สไตล์ทีม',
        instruction:
          'กดบันทึกเข้าคลัง Shadow Coach เพื่อส่งบริบทไปที่ A3, A8 และ A10 อัตโนมัติ พร้อมเลื่อนดูแผน 30-60-90 และ Heatmap ด้านล่าง',
        outcome:
          'ยกระดับพนักงานขายทั้งทีมให้สื่อสารและปิดดีลได้ใกล้เคียงมาตรฐานของ Manager',
      },
    ],
    proTip:
      'แค่หัวหน้าทีมใส่ตัวอย่างคำตอบจริงเพียง 3–5 สถานการณ์ที่เจอบ่อยใน Shadow Coach ระบบจะนำสไตล์นี้ไปใช้ทั้งตอนร่างใบเสนอราคา A3 และตอนโค้ชซ้อมขาย A10 ทันที',
  },
  {
    id: 'step-08',
    stepNumber: 'STEP 08',
    quickLabel: 'A10',
    agentBadge: 'A10 · ROLE-PLAY ARENA',
    title: 'AI Role-Play Coach (A10)',
    subtitle: 'ห้องซ้อมรับมือข้อโต้แย้งจริงก่อนลงสนาม',
    route: '/roleplay',
    routeLabel: 'เปิดห้องซ้อม Role-Play (A10)',
    image: '/manual/08-a10-roleplay-guide.png',
    downloadName: '08-a10-roleplay-guide.png',
    roles: ['manager'],
    flow: {
      from: 'A4 สกัดข้อโต้แย้ง + A8 ชี้จุดอ่อน',
      here: 'เลือกเคสจำลอง & ซ้อมโต้ตอบกับ AI',
      next: 'ได้คะแนน Live Scorecard -> อัปเดต A1/A8',
    },
    actions: [
      {
        pin: 1,
        label: 'แถบสรุปพัฒนาการ Role-Play',
        instruction:
          'ติดตามคะแนนล่าสุด (เช่น 70/100), แนวโน้มเปรียบเทียบกับรอบก่อนหน้า และกราฟเส้นเทียบเกณฑ์ผ่าน 80 คะแนน',
        outcome:
          'เห็นความก้าวหน้าของการฝึกซ้อมเป็นตัวเลขชัดเจนก่อนออกไปพบลูกค้าจริง',
      },
      {
        pin: 2,
        label: 'เคสจำลองจากประชุมจริง A4 (ปกปิดชื่อ PDPA)',
        instruction:
          'AI ดึงข้อโต้แย้งจริงที่เซลส์เคยติดขัดจาก A4 มาสร้างเป็นโจทย์ซ้อม โดยปกปิดชื่อลูกค้าและข้อมูลองค์กรตามหลัก PDPA',
        outcome:
          'กดปุ่ม "เริ่มซ้อม" เพื่อลงฝึกตอบคำถามกับสถานการณ์จริงที่ทีมเคยพลาด',
      },
      {
        pin: 3,
        label: 'เลือกโหมดซ้อม & บทบาทลูกค้า (C-Level / จัดซื้อ)',
        instruction:
          'สลับโหมด Discovery, Cold Call 15 วินาที หรือ พรีเซนต์ตามต้นแบบหัวหน้า พร้อมเลือก Persona คู่สนทนาที่ต้องการฝึก',
        outcome:
          'ฝึกซ้อมรับมือได้ครบทุกด่าน ตั้งแต่ Staff/Admin, Manager/จัดซื้อ ไปจนถึง C-Level/MD',
      },
      {
        pin: 4,
        label: 'Live Scorecard 4 แกนแบบ Real-time',
        instruction:
          'ดูคะแนนสดทุกครั้งที่โต้ตอบ (Opening & Hook, Discovery, Objection, Closing) พร้อมคำแนะนำสั้นกระชับ 2 บรรทัด',
        outcome:
          'บันทึกสถิติขึ้นหน้า A8 /team และ Dashboard A1 เพื่อปลดล็อกสถานะ PASS ก่อนลงสนาม',
      },
    ],
    proTip:
      'แนะนำให้ซ้อมโหมด "พรีเซนต์ตามต้นแบบหัวหน้า" กับเคสที่เคยหลุดดีลจาก A4 จนทำคะแนน Live Scorecard แตะ 80+ ก่อนเข้าพบลูกค้าสำคัญรอบถัดไป',
  },
];

const ALL_PLATES: LightboxPlate[] = [
  OVERVIEW_PLATE,
  ...GUIDE_STEPS.map((step) => ({
    id: step.id,
    badge: `${step.stepNumber} · ${step.agentBadge}`,
    title: step.title,
    image: step.image,
    downloadName: step.downloadName,
  })),
];

export default function HowToManualPage() {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const visibleSteps = useMemo(() => {
    if (roleFilter === 'all') return GUIDE_STEPS;
    return GUIDE_STEPS.filter((step) => step.roles.includes(roleFilter));
  }, [roleFilter]);

  const activePlate =
    lightboxIndex !== null ? ALL_PLATES[lightboxIndex] ?? null : null;

  const closeLightbox = useCallback(() => {
    setLightboxIndex(null);
  }, []);

  const showPrevPlate = useCallback(() => {
    setLightboxIndex((prev) =>
      prev === null ? null : (prev - 1 + ALL_PLATES.length) % ALL_PLATES.length
    );
  }, []);

  const showNextPlate = useCallback(() => {
    setLightboxIndex((prev) =>
      prev === null ? null : (prev + 1) % ALL_PLATES.length
    );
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
            <a
              href="#overview"
              className="rounded-full px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-white hover:text-[#1D4ED8]"
            >
              ภาพรวม
            </a>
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
            <a
              href="#overview"
              className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#1D4ED8]/40 hover:text-[#1D4ED8]"
            >
              ภาพรวม
            </a>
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
        {/* 2. Obsidian Hero & Master Workflow Overview */}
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
                  เรียนรู้วิธีใช้งานจริงทีละจุดตามตัวเลข 1–4 บนภาพหน้าจอ ตั้งแต่เตรียมพบลูกค้า อัดเสียงประชุม A4 ครั้งเดียว
                  ไปจนถึงส่งใบเสนอราคา ซิงก์ CRM วิเคราะห์ Win/Loss และห้องซ้อม AI Role-Play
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
                  9 ภาพคู่มือความละเอียด 1920x1080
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
                  สำหรับผู้บริหาร / Manager (A1, A7–A10)
                </button>
              </div>

              <p className="text-xs font-medium text-zinc-400 tabular-nums">
                กำลังแสดง {visibleSteps.length} จาก {GUIDE_STEPS.length} ขั้นตอน
              </p>
            </div>

            {/* Master Workflow Overview Plate */}
            <div className="mt-6 overflow-hidden rounded-2xl border border-zinc-800 bg-[#18181B] shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3 sm:px-5">
                <div className="flex items-center gap-2.5">
                  <span className="rounded-md bg-[#1D4ED8] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-white">
                    OVERVIEW
                  </span>
                  <p className="text-xs font-medium text-zinc-200 sm:text-sm">
                    แผนผังเชื่อมข้อมูลทั้ง 8 หน้าจอ (A1 → A10)
                  </p>
                </div>

                <div
                  data-print-hide="true"
                  className="flex items-center gap-2 print:hidden"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(0)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition-colors hover:border-zinc-500 hover:text-white"
                  >
                    <ZoomIn className="h-3.5 w-3.5" strokeWidth={1.6} />
                    ขยายภาพเต็มจอ
                  </button>
                  <a
                    href={OVERVIEW_PLATE.image}
                    download={OVERVIEW_PLATE.downloadName}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF]"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.6} />
                    ดาวน์โหลดภาพ PNG
                  </a>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setLightboxIndex(0)}
                aria-label="ขยายภาพแผนผังการทำงานรวมเต็มจอ"
                className="group relative block w-full overflow-hidden bg-black text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
              >
                <div className="relative aspect-video w-full">
                  <Image
                    src={OVERVIEW_PLATE.image}
                    alt={OVERVIEW_PLATE.title}
                    width={1920}
                    height={1080}
                    unoptimized
                    priority
                    className="h-full w-full object-contain"
                  />
                </div>
                <span
                  data-print-hide="true"
                  className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/75 px-3 py-1.5 text-xs font-semibold text-white opacity-90 backdrop-blur-sm transition-opacity group-hover:opacity-100 print:hidden"
                >
                  <ZoomIn className="h-3.5 w-3.5 text-blue-400" strokeWidth={1.6} />
                  คลิกเพื่อขยายภาพ 1920x1080
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* 3. Detailed Step-by-Step Guide Sections */}
        <section className="py-10 sm:py-14">
          <div className="mx-auto max-w-6xl space-y-10 px-4 sm:space-y-12 sm:px-6">
            {visibleSteps.map((step) => {
              const plateIndex = ALL_PLATES.findIndex(
                (plate) => plate.id === step.id
              );

              return (
                <article
                  key={step.id}
                  id={step.id}
                  className="scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                >
                  {/* Step Header + Flow Strip */}
                  <div className="border-b border-slate-200 bg-slate-50/70 p-4 sm:p-6">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center rounded-full bg-[#1D4ED8] px-3 py-1 text-xs font-semibold tracking-wide text-white tabular-nums">
                            {step.stepNumber}
                          </span>
                          <span className="inline-flex items-center rounded-full border border-blue-200 bg-[#EFF4FF] px-3 py-1 text-xs font-semibold text-[#1D4ED8]">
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
                        <span className="shrink-0 rounded-md bg-[#EFF4FF] px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                          ทำหน้านี้
                        </span>
                        <span className="text-xs font-semibold text-[#1D4ED8]">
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

                  {/* Visual Plate + 4-Card Action Guide */}
                  <div className="p-4 sm:p-6">
                    {/* Crisp 16:9 Annotated Plate */}
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-[#09090B]">
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxIndex(plateIndex >= 0 ? plateIndex : 0)
                        }
                        aria-label={`ขยายภาพคู่มือ ${step.title}`}
                        className="group relative block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
                      >
                        <div className="relative aspect-video w-full">
                          <Image
                            src={step.image}
                            alt={`${step.stepNumber}: ${step.title}`}
                            width={1920}
                            height={1080}
                            unoptimized
                            className="h-full w-full object-contain"
                          />
                        </div>
                        <span
                          data-print-hide="true"
                          className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/80 px-3 py-1.5 text-xs font-semibold text-white opacity-90 backdrop-blur-sm transition-opacity group-hover:opacity-100 print:hidden"
                        >
                          <ZoomIn
                            className="h-3.5 w-3.5 text-blue-400"
                            strokeWidth={1.6}
                          />
                          คลิกขยายภาพเต็มจอ
                        </span>
                      </button>
                    </div>

                    {/* 4-Card Action Guide Grid */}
                    <div className="mt-6">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#09090B] sm:text-base">
                          วิธีใช้งานทีละจุด (ตรงตามเลข 1–4 บนภาพ)
                        </h3>
                        <span className="text-xs text-slate-500">
                          {step.routeLabel}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {step.actions.map((action) => (
                          <div
                            key={action.pin}
                            className="flex break-inside-avoid flex-col justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 transition-colors hover:border-blue-200"
                          >
                            <div>
                              <div className="flex items-start gap-3">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-xs font-bold text-white tabular-nums">
                                  {action.pin}
                                </span>
                                <h4 className="pt-0.5 text-sm font-semibold leading-snug text-[#09090B]">
                                  {action.label}
                                </h4>
                              </div>
                              <p className="mt-2.5 text-xs leading-[1.7] text-slate-700 sm:text-[13px]">
                                {action.instruction}
                              </p>
                            </div>

                            <div className="mt-3 flex items-start gap-2 rounded-lg border border-blue-100 bg-[#EFF4FF]/80 px-3 py-2 text-xs leading-relaxed text-[#1E40AF]">
                              <CheckCircle2
                                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1D4ED8]"
                                strokeWidth={1.7}
                              />
                              <span>
                                <strong className="font-semibold">
                                  ผลลัพธ์:{' '}
                                </strong>
                                {action.outcome}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Concise Pro Tip Box */}
                    <div className="mt-5 flex break-inside-avoid items-start gap-3 rounded-xl border border-amber-200/80 bg-amber-50/70 p-4">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                        <Lightbulb className="h-4 w-4" strokeWidth={1.7} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-amber-900 sm:text-sm">
                          เคล็ดลับหน้างานจริง (Pro Tip)
                        </p>
                        <p className="mt-1 text-xs leading-[1.65] text-amber-950/85 sm:text-[13px]">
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

        {/* 5. Bottom Dark CTA Footer */}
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

      {/* 4. Fullscreen Image Lightbox Modal */}
      {activePlate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activePlate.title}
          data-print-hide="true"
          onClick={closeLightbox}
          className="fixed inset-0 z-50 flex flex-col bg-black/95 p-3 backdrop-blur-md sm:p-6 print:hidden"
        >
          {/* Top Bar */}
          <div
            onClick={(event) => event.stopPropagation()}
            className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/90 px-3 py-2.5 text-white sm:px-4"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="shrink-0 rounded-md bg-[#1D4ED8] px-2 py-0.5 text-[11px] font-semibold">
                {activePlate.badge}
              </span>
              <p className="truncate text-xs font-medium text-zinc-200 sm:text-sm">
                {activePlate.title}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="hidden text-xs font-medium text-zinc-400 tabular-nums sm:inline">
                {(lightboxIndex ?? 0) + 1} / {ALL_PLATES.length}
              </span>
              <a
                href={activePlate.image}
                download={activePlate.downloadName}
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

          {/* Image Stage with Prev/Next */}
          <div
            onClick={(event) => event.stopPropagation()}
            className="relative mx-auto mt-3 flex min-h-0 w-full max-w-7xl flex-1 items-center justify-center"
          >
            <button
              type="button"
              onClick={showPrevPlate}
              aria-label="ภาพก่อนหน้า"
              className="absolute left-1 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/75 text-white transition-colors hover:bg-black sm:left-3 sm:h-11 sm:w-11"
            >
              <ChevronLeft className="h-5 w-5" strokeWidth={1.8} />
            </button>

            <div className="relative h-full w-full overflow-hidden rounded-xl border border-zinc-800 bg-black">
              <Image
                src={activePlate.image}
                alt={activePlate.title}
                width={1920}
                height={1080}
                unoptimized
                className="h-full w-full object-contain"
              />
            </div>

            <button
              type="button"
              onClick={showNextPlate}
              aria-label="ภาพถัดไป"
              className="absolute right-1 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/75 text-white transition-colors hover:bg-black sm:right-3 sm:h-11 sm:w-11"
            >
              <ChevronRight className="h-5 w-5" strokeWidth={1.8} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
