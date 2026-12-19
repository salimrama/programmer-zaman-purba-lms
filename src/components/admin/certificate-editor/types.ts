import type { CertificateLayoutConfig } from "@/lib/certificate-template";

export interface CertificateEditorCourse {
  id: string;
  title: string;
  code: string;
  certPrefix: string;
  certificateTemplateId: string | null;
}

export interface CertificateEditorTemplate {
  id: string;
  name: string;
  bgImagePath: string;
  bgWidth: number;
  bgHeight: number;
  layoutConfig: CertificateLayoutConfig;
  isDefault: boolean;
  linkedCourseIds: string[];
}

export interface CertificateEditorProps {
  mode: "create" | "edit";
  templateId?: string;
  initialTemplate: CertificateEditorTemplate | null;
  courses: CertificateEditorCourse[];
  initialCourseId: string;
}
