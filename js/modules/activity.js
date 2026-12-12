/* =====================================================================
   StemQuest — js/modules/activity.js (SV3)
   Gộp các bảng dữ liệu thành dòng "hoạt động gần đây".
   Dùng chung cho admin-dashboard.html và profile.html
   ===================================================================== */

/**
 * @param {object} db { users, projects, challenges, submissions, scores, feedbacks }
 * @returns {{ userId: string, userName: string, action: string, at: string, status: string }[]} mới nhất trước
 */
export function buildActivities({ users = [], projects = [], challenges = [], submissions = [], scores = [], feedbacks = [] }) {
  const nameOf = (id) => users.find((u) => u.id === id)?.fullName || 'Không xác định';
  const titleOf = (id) => [...projects, ...challenges].find((t) => t.id === id)?.title || 'nội dung đã lưu trữ';

  return [
    ...users.map((u) => ({
      userId: u.id, userName: u.fullName, action: 'Tạo tài khoản', at: u.createdAt, status: u.status
    })),
    ...projects.map((p) => ({
      userId: p.teacherId, userName: nameOf(p.teacherId), action: `Tạo dự án “${p.title}”`, at: p.createdAt, status: p.status
    })),
    ...submissions.map((s) => ({
      userId: s.studentId, userName: nameOf(s.studentId), action: `Nộp bài “${titleOf(s.targetId)}”`, at: s.submittedAt, status: s.status
    })),
    ...scores.filter((s) => s.gradedBy).map((s) => ({
      userId: s.gradedBy, userName: nameOf(s.gradedBy), action: `Chấm bài của ${nameOf(s.studentId)}: ${s.score} điểm`, at: s.updatedAt, status: 'completed'
    })),
    ...feedbacks.map((f) => ({
      userId: '', userName: f.authorName, action: `Góp ý “${f.topicTitle}”`, at: f.createdAt, status: f.status
    }))
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
}
