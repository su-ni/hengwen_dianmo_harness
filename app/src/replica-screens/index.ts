/* 24 屏 React 组件注册表（自动生成） */
import { Home, homeFace, homeTitle } from './home'
import { Overview, overviewFace, overviewTitle } from './overview'
import { Today, todayFace, todayTitle } from './today'
import { Classroom, classroomFace, classroomTitle } from './classroom'
import { Course, courseFace, courseTitle } from './course'
import { Courses, coursesFace, coursesTitle } from './courses'
import { Canvas, canvasFace, canvasTitle } from './canvas'
import { Maps, mapsFace, mapsTitle } from './maps'
import { Practice, practiceFace, practiceTitle } from './practice'
import { Wrong, wrongFace, wrongTitle } from './wrong'
import { Exam, examFace, examTitle } from './exam'
import { Vocab, vocabFace, vocabTitle } from './vocab'
import { Explain, explainFace, explainTitle } from './explain'
import { Library, libraryFace, libraryTitle } from './library'
import { Shots, shotsFace, shotsTitle } from './shots'
import { Writing, writingFace, writingTitle } from './writing'
import { Plan, planFace, planTitle } from './plan'
import { Stats, statsFace, statsTitle } from './stats'
import { Halo, haloFace, haloTitle } from './halo'
import { Skills, skillsFace, skillsTitle } from './skills'
import { Chat, chatFace, chatTitle } from './chat'
import { Settings, settingsFace, settingsTitle } from './settings'
import { Search, searchFace, searchTitle } from './search'
import { Guide, guideFace, guideTitle } from './guide'
export type ScreenDef = { Comp: React.ComponentType<{ go?: (f: string) => void }>; face: string; name: string }
export const SCREENS: Record<string, ScreenDef> = {
  'home.html': { Comp: Home, face: homeFace, name: homeTitle },
  'overview.html': { Comp: Overview, face: overviewFace, name: overviewTitle },
  'today.html': { Comp: Today, face: todayFace, name: todayTitle },
  'classroom.html': { Comp: Classroom, face: classroomFace, name: classroomTitle },
  'course.html': { Comp: Course, face: courseFace, name: courseTitle },
  'courses.html': { Comp: Courses, face: coursesFace, name: coursesTitle },
  'canvas.html': { Comp: Canvas, face: canvasFace, name: canvasTitle },
  'maps.html': { Comp: Maps, face: mapsFace, name: mapsTitle },
  'practice.html': { Comp: Practice, face: practiceFace, name: practiceTitle },
  'wrong.html': { Comp: Wrong, face: wrongFace, name: wrongTitle },
  'exam.html': { Comp: Exam, face: examFace, name: examTitle },
  'vocab.html': { Comp: Vocab, face: vocabFace, name: vocabTitle },
  'explain.html': { Comp: Explain, face: explainFace, name: explainTitle },
  'library.html': { Comp: Library, face: libraryFace, name: libraryTitle },
  'shots.html': { Comp: Shots, face: shotsFace, name: shotsTitle },
  'writing.html': { Comp: Writing, face: writingFace, name: writingTitle },
  'plan.html': { Comp: Plan, face: planFace, name: planTitle },
  'stats.html': { Comp: Stats, face: statsFace, name: statsTitle },
  'halo.html': { Comp: Halo, face: haloFace, name: haloTitle },
  'skills.html': { Comp: Skills, face: skillsFace, name: skillsTitle },
  'chat.html': { Comp: Chat, face: chatFace, name: chatTitle },
  'settings.html': { Comp: Settings, face: settingsFace, name: settingsTitle },
  'search.html': { Comp: Search, face: searchFace, name: searchTitle },
  'guide.html': { Comp: Guide, face: guideFace, name: guideTitle }
}
export type ScreenKey = keyof typeof SCREENS
