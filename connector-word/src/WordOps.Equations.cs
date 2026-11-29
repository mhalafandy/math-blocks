using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using Word = Microsoft.Office.Interop.Word;

namespace MathBlocks.WordConnector
{
    /// <summary>
    /// One MathBlocks equation in a document, whatever form it has:
    /// - a Classic equation is a picture whose Title is its ID (mb1|block|instance) and whose EMF
    ///   comment carries its source (with the ID again, as a fallback when the title is edited);
    /// - a native Word equation (OMML) sits in a content control whose tag is its ID (OMML has no
    ///   place for an ID); so does a Classic equation from an older build until Repair converts it.
    /// </summary>
    internal sealed class Eq
    {
        public readonly Word.ContentControl Control;
        public readonly Word.InlineShape Picture;

        public Eq(Word.ContentControl control) => Control = control;
        public Eq(Word.InlineShape picture) => Picture = picture;

        public bool IsPicture => Picture != null;

        /// <summary>A MathBlocks embedded object (the Classic form since the object build).</summary>
        public bool IsObject => Picture != null && WordOps.IsMathBlocksObject(Picture);

        public string Tag
        {
            get => IsPicture ? WordOps.TagOf(Picture) : Control.Tag;
            set
            {
                if (IsPicture) WordOps.SetPictureTag(Picture, value);
                else Control.Tag = value;
            }
        }

        public Word.Range Range => IsPicture ? Picture.Range : Control.Range;

        /// <summary>Position just before the equation (outside a wrapper's start mark).</summary>
        public int Before => IsPicture ? Picture.Range.Start : Control.Range.Start - 1;

        /// <summary>Position just after the equation (outside a wrapper's end mark).</summary>
        public int After => IsPicture ? Picture.Range.End : Control.Range.End + 1;

        public Word.Range Paragraph => Range.Paragraphs[1].Range;

        public string Xml => IsPicture ? WordOps.ShapeXml(Picture) : Range.WordOpenXML;

        /// <summary>Where it is: "main", "footnotes", "endnotes", "textbox", "header", "footer", "comments".</summary>
        public string Story => WordOps.StoryName(Range);

        public override string ToString() => (IsPicture ? "picture " : "wrapper ") + Tag;
    }

    internal sealed partial class WordOps
    {

        internal static bool IsTag(string t) => t != null && t.StartsWith(TagPrefix, StringComparison.Ordinal);

        /// <summary>
        /// The picture's title. Word does not implement Title for VML pictures (it throws
        /// NotImplementedException, not a COMException): then null.
        /// </summary>
        internal static string RawTitleOf(Word.InlineShape s)
        {
            if (_noTitles) return null;
            try
            {
                return s.Title;
            }
            catch (NotImplementedException)
            {
                // VML pictures (ours, MathType's): asked once, then not again this session (exceptions are slow).
                _noTitles = true;
                Log.Info("Word has no title on these pictures (VML): equation IDs are read from the alt text and the hidden source");
                return null;
            }
            catch (Exception)
            {
                return null;
            }
        }

        private static bool _noTitles;

        internal static string AltOf(Word.InlineShape s)
        {
            try
            {
                return s.AlternativeText;
            }
            catch (Exception)
            {
                return null;
            }
        }

        /// <summary>A picture's ID from its properties, without reading XML: title, else alt text. Null if neither.</summary>
        internal static string TagOf(Word.InlineShape s)
        {
            var t = EquationIdentity.ResolvePictureTag(RawTitleOf(s), AltOf(s), null, out _);
            if (t != null) return t;
            // A MathBlocks object whose alt text was edited or lost: the ID in its own data.
            try
            {
                if (s.Type == Word.WdInlineShapeType.wdInlineShapeEmbeddedOLEObject && IsMathBlocksObject(s)) return ObjectDataTag(s);
            }
            catch (Exception)
            {
            }
            return null;
        }

        /// <summary>Writes the ID to every place that can hold it: the alt text (always) and the title (where Word supports it).</summary>
        internal static void SetPictureTag(Word.InlineShape s, string tag, string mode = null, string latex = null)
        {
            InvalidateReadScope(EquationIdentity.ResolvePictureTag(RawTitleOf(s), AltOf(s), null, out _), tag);
            var alt = AltOf(s);
            var want = EquationIdentity.AltWithTag(alt, tag, mode, latex);
            try
            {
                if (alt != want) s.AlternativeText = want;
            }
            catch (Exception ex)
            {
                Log.Error("could not write the ID " + tag + " into the picture's alt text", ex);
            }
            try
            {
                if (!_noTitles && RawTitleOf(s) != tag) s.Title = tag;
            }
            catch (Exception)
            {
                // VML picture: no title; the alt text and the hidden source carry the ID.
            }
        }

        /// <summary>A picture that is a Classic equation, judged without reading its XML (ID or MathBlocks alt text).</summary>
        internal static bool LooksLikeEquation(Word.InlineShape s) => TagOf(s) != null || EquationIdentity.IsEquationAlt(AltOf(s));

        /// <summary>The ID stored in a picture's hidden source (EMF comment JSON), if any.</summary>
        internal static string SourceTag(string source) => EquationIdentity.SourceTag(source);

        /// <summary>Content controls tagged as MathBlocks wrappers (native equations; older Classic ones).</summary>
        internal static List<Word.ContentControl> WrapperControls(Word.Document doc)
        {
            var list = new List<Word.ContentControl>();
            foreach (Word.ContentControl cc in doc.ContentControls)
                if (IsMathBlocks(cc)) list.Add(cc);
            return list;
        }

        /// <summary>
        /// Every MathBlocks equation of the document: the main text in document order, then those in footnotes,
        /// endnotes, text boxes, headers and footers (each story in its order).
        /// </summary>
        internal static List<Eq> AllEquations(Word.Document doc)
        {
            var list = new List<Eq>();
            foreach (Word.InlineShape s in doc.InlineShapes)
            {
                if (!IsTag(TagOf(s))) continue;
                if (InsideMathBlocksControl(s.Range)) continue; // an older wrapped equation: listed by its wrapper
                list.Add(new Eq(s));
            }
            foreach (var cc in WrapperControls(doc)) list.Add(new Eq(cc));
            var main = WithoutTrackedDeletions(doc, list).OrderBy(e => SafeStart(e)).ToList();
            foreach (var story in OtherStories(doc)) main.AddRange(WithoutTrackedDeletions(doc, StoryEquations(story, null)).OrderBy(e => SafeStart(e)));
            return main;
        }

        /// <summary>The equations of one story other than the main text (all, or those with this ID).</summary>
        private static List<Eq> StoryEquations(Word.Range story, string tag)
        {
            var list = new List<Eq>();
            try
            {
                foreach (Word.InlineShape s in story.InlineShapes)
                {
                    var t = TagOf(s);
                    if (!IsTag(t) || (tag != null && t != tag)) continue;
                    if (InsideMathBlocksControl(s.Range)) continue;
                    list.Add(new Eq(s));
                }
                foreach (Word.ContentControl cc in story.ContentControls)
                    if (IsMathBlocks(cc) && (tag == null || cc.Tag == tag)) list.Add(new Eq(cc));
            }
            catch (COMException)
            {
            }
            return list;
        }

        /// <summary>
        /// Every story of the document other than the main text that can hold equations: footnotes, endnotes, text
        /// boxes, headers and footers (each linked story followed through NextStoryRange). Comments are left out.
        /// </summary>
        internal static IEnumerable<Word.Range> OtherStories(Word.Document doc)
        {
            var list = new List<Word.Range>();
            try
            {
                foreach (Word.Range first in doc.StoryRanges)
                {
                    Word.WdStoryType type;
                    try { type = first.StoryType; } catch (COMException) { continue; }
                    if (type == Word.WdStoryType.wdMainTextStory || type == Word.WdStoryType.wdCommentsStory) continue;
                    if (type == Word.WdStoryType.wdFootnoteSeparatorStory || type == Word.WdStoryType.wdFootnoteContinuationSeparatorStory || type == Word.WdStoryType.wdFootnoteContinuationNoticeStory) continue;
                    if (type == Word.WdStoryType.wdEndnoteSeparatorStory || type == Word.WdStoryType.wdEndnoteContinuationSeparatorStory || type == Word.WdStoryType.wdEndnoteContinuationNoticeStory) continue;
                    var r = first;
                    for (int guard = 0; r != null && guard < 10000; guard++)
                    {
                        list.Add(r);
                        try { r = r.NextStoryRange; } catch (COMException) { r = null; }
                    }
                }
            }
            catch (COMException)
            {
            }
            return list;
        }

        /// <summary>The story a range is in, by name (see Eq.Story).</summary>
        internal static string StoryName(Word.Range r)
        {
            try
            {
                switch (r.StoryType)
                {
                    case Word.WdStoryType.wdMainTextStory: return "main";
                    case Word.WdStoryType.wdFootnotesStory: return "footnotes";
                    case Word.WdStoryType.wdEndnotesStory: return "endnotes";
                    case Word.WdStoryType.wdTextFrameStory: return "textbox";
                    case Word.WdStoryType.wdCommentsStory: return "comments";
                    case Word.WdStoryType.wdEvenPagesHeaderStory:
                    case Word.WdStoryType.wdPrimaryHeaderStory:
                    case Word.WdStoryType.wdFirstPageHeaderStory: return "header";
                    case Word.WdStoryType.wdEvenPagesFooterStory:
                    case Word.WdStoryType.wdPrimaryFooterStory:
                    case Word.WdStoryType.wdFirstPageFooterStory: return "footer";
                    default: return "other";
                }
            }
            catch (COMException)
            {
                return "main";
            }
        }

        /// <summary>
        /// With track changes, an updated or deleted equation stays in the document as a tracked deletion
        /// (with the same ID) until the change is accepted: it is not an equation any more, nor a duplicate.
        /// </summary>
        private static List<Eq> WithoutTrackedDeletions(Word.Document doc, List<Eq> list)
        {
            try
            {
                var facts = FactsOf(doc);
                if (facts != null ? facts.NoRevisions : doc.Revisions.Count == 0) return list;
            }
            catch (COMException)
            {
                return list;
            }
            return list.Where(e => !IsTrackedDeletion(e)).ToList();
        }

        private static bool IsTrackedDeletion(Eq e)
        {
            try
            {
                foreach (Word.Revision r in e.Range.Revisions)
                    if (r.Type == Word.WdRevisionType.wdRevisionDelete) return true;
            }
            catch (COMException)
            {
            }
            return false;
        }

        private static int SafeStart(Eq e)
        {
            try
            {
                return e.Range.Start;
            }
            catch (COMException)
            {
                return int.MaxValue;
            }
        }

        /// <summary>
        /// The content controls with this tag; empty, never null. Word 16.0.19628 returns null (not an empty
        /// collection) from SelectContentControlsByTag when the document has no content controls at all, so every
        /// insert into a new blank document failed (0.1.179 core self-test). Always call this, never Word's directly.
        /// </summary>
        internal static List<Word.ContentControl> ControlsWithTag(Word.Document doc, string tag)
        {
            var list = new List<Word.ContentControl>();
            var found = doc.SelectContentControlsByTag(tag);
            if (found == null) return list;
            foreach (Word.ContentControl cc in found) list.Add(cc);
            return list;
        }

        /// <summary>The equations with this ID (one normally; copies share it until they get their own).</summary>
        internal static List<Eq> FindByTag(Word.Document doc, string tag)
        {
            var list = new List<Eq>();
            var scoped = ScopedPicturesWithTag(doc, tag);
            if (scoped != null) foreach (var s in scoped) list.Add(new Eq(s));
            else foreach (Word.InlineShape s in doc.InlineShapes)
                if (TagOf(s) == tag && !InsideMathBlocksControl(s.Range)) list.Add(new Eq(s));
            var facts = FactsOf(doc);
            if (facts != null) { if (facts.ControlsByTag.TryGetValue(tag, out var ccs)) foreach (var cc in ccs) list.Add(new Eq(cc)); }
            else foreach (var cc in ControlsWithTag(doc, tag)) list.Add(new Eq(cc));
            var found = WithoutTrackedDeletions(doc, list).OrderBy(e => SafeStart(e)).ToList();
            if (found.Count > 0) return found;
            // Not in the main text: footnotes, endnotes, text boxes, headers and footers.
            foreach (var story in OtherStories(doc)) found.AddRange(WithoutTrackedDeletions(doc, StoryEquations(story, tag)));
            return found;
        }

        private static string NewTagLike(string tag)
        {
            var parts = (tag ?? "").Split('|');
            return "mb1|" + (parts.Length == 3 ? parts[1] : "-") + "|" + RandomId(12);
        }

        /// <summary>
        /// A picture's ID from whatever survived — title, alt text, hidden source (EMF), else the number
        /// bookmark of its paragraph — written back to the places that lost it. A MathBlocks picture with
        /// none of these gets a new ID. Null when the picture is not a MathBlocks equation.
        /// </summary>
        internal string EnsurePictureTag(Word.InlineShape s)
        {
            var title = RawTitleOf(s);
            var alt = AltOf(s);
            var known = EquationIdentity.ResolvePictureTag(title, alt, null, out var from);
            if (known != null)
            {
                if (from == "title" && EquationIdentity.AltTag(alt) == null && EquationIdentity.IsEquationAlt(alt))
                {
                    SetPictureTag(s, known);
                    Log.Info("picture ID " + known + ": alt text restored from the title");
                }
                return known;
            }
            var source = PictureSource(ShapeXml(s));
            if (source == null) return null;
            var tag = SourceTag(source);
            var why = "restored from its hidden source";
            var block = Regex.Match(source, "\"block\"\\s*:\\s*\"([0-9A-Za-z]{16})\"").Groups[1].Value;
            if (tag == null)
            {
                // No ID in the source (older pictures): the number bookmark in its paragraph, if no other
                // equation already has that ID, keeps the equation tied to its number and references.
                var id = BookmarkedInstance(s);
                if (id != null)
                {
                    var candidate = "mb1|" + (string.IsNullOrEmpty(block) ? "-" : block) + "|" + id;
                    if (FindByTag(s.Range.Document, candidate).Count == 0)
                    {
                        tag = candidate;
                        why = "restored from its number bookmark";
                    }
                }
            }
            if (tag == null)
            {
                tag = "mb1|" + (string.IsNullOrEmpty(block) ? "-" : block) + "|" + RandomId(12);
                why = "new (no ID in its source)";
            }
            var mode = Regex.Match(source, "\"mode\"\\s*:\\s*\"(display|inline|numbered)\"").Groups[1].Value;
            SetPictureTag(s, tag, string.IsNullOrEmpty(mode) ? null : mode, EquationIdentity.FirstLatex(source));
            Log.Info("picture ID " + why + ": " + tag + " (title \"" + (title ?? "n/a") + "\", alt \"" + Short(alt ?? "") + "\")");
            return tag;
        }

        /// <summary>The instance ID of a _MBEq_ bookmark in the picture's paragraph, when that paragraph holds only this equation.</summary>
        private static string BookmarkedInstance(Word.InlineShape s)
        {
            try
            {
                var para = s.Range.Paragraphs[1].Range;
                int pictures = 0;
                foreach (Word.InlineShape o in para.InlineShapes)
                    if (LooksLikeEquation(o) || IsTag(TagOf(o))) pictures++;
                if (pictures != 1) return null;
                var doc = s.Range.Document;
                bool hidden = doc.Bookmarks.ShowHidden;
                doc.Bookmarks.ShowHidden = true;
                try
                {
                    foreach (Word.Bookmark bm in para.Bookmarks)
                    {
                        if (!bm.Name.StartsWith(BookmarkPrefix, StringComparison.Ordinal)) continue;
                        var id = bm.Name.Substring(BookmarkPrefix.Length);
                        if (Regex.IsMatch(id, "^[0-9A-Za-z]{6,}$")) return id;
                    }
                }
                finally
                {
                    doc.Bookmarks.ShowHidden = hidden;
                }
            }
            catch (COMException)
            {
            }
            return null;
        }

        /// <summary>
        /// Copies, not originals, get a new ID. Among equations sharing an ID, the one the number
        /// bookmark (and so the references) belongs to keeps it; otherwise the earliest in the document.
        /// Linked copies keep their block (a copy of a linked equation is another linked copy). The
        /// decision is logged. Returns the renamed pairs (from → to).
        /// </summary>
        internal List<Dictionary<string, object>> ResolveDuplicates(Word.Document doc, string onlyTag = null)
        {
            var pairs = new List<Dictionary<string, object>>();
            var groups = (onlyTag != null ? FindByTag(doc, onlyTag) : AllEquations(doc)).GroupBy(e => e.Tag).Where(g => g.Count() > 1).ToList();
            if (groups.Count == 0) return pairs;
            var undo = _app.UndoRecord;
            var own = !undo.IsRecordingCustomRecord;
            if (own) undo.StartCustomRecord("Give copied equations their own ID");
            bool hidden = doc.Bookmarks.ShowHidden;
            doc.Bookmarks.ShowHidden = true;
            try
            {
                foreach (var g in groups)
                {
                    var tag = g.Key;
                    var list = g.ToList();
                    var bookmark = BookmarkPrefix + InstanceId(tag);
                    var marks = new List<bool>();
                    foreach (var e in list)
                    {
                        bool has = false;
                        try
                        {
                            foreach (Word.Bookmark bm in e.Paragraph.Bookmarks)
                                if (bm.Name == bookmark || bm.Name == NumberOnlyName(bookmark)) { has = true; break; }
                        }
                        catch (COMException)
                        {
                        }
                        marks.Add(has);
                    }
                    var keeper = list[EquationIdentity.ChooseKeeper(marks, out var reason)];
                    foreach (var e in list)
                    {
                        if (e == keeper) continue;
                        var newTag = NewTagLike(tag);
                        if (!e.IsPicture) Unlock(e.Control);
                        e.Tag = newTag;
                        pairs.Add(new Dictionary<string, object> { ["from"] = tag, ["to"] = newTag });
                        Log.Info("duplicate ID " + tag + ": the " + (e.IsPicture ? "picture" : "wrapper") + " at " + SafeStart(e) + " is a copy → " + newTag + "; the one at " + SafeStart(keeper) + " keeps it (" + reason + ")");
                    }
                }
            }
            finally
            {
                doc.Bookmarks.ShowHidden = hidden;
                if (own) undo.EndCustomRecord();
            }
            return pairs;
        }

        /// <summary>
        /// Floating MathBlocks pictures (a paste can make them float) go back in line with the text,
        /// in one undo step. Returns how many.
        /// </summary>
        internal int InlineFloatingNow(Word.Document doc, Word.Range only = null)
        {
            var list = new List<Word.Shape>();
            try
            {
                foreach (Word.Shape sh in only != null ? only.ShapeRange : (System.Collections.IEnumerable)doc.Shapes)
                    if (IsMathBlocksShape(sh) && !IsInlineWrap(sh)) list.Add(sh);
            }
            catch (COMException)
            {
                return 0;
            }
            if (list.Count == 0) return 0;
            var undo = _app.UndoRecord;
            var own = !undo.IsRecordingCustomRecord;
            if (own) undo.StartCustomRecord("Put equation back in line");
            int n = 0;
            try
            {
                foreach (var sh in list)
                {
                    try
                    {
                        string wrap = "?";
                        try { wrap = sh.WrapFormat.Type.ToString(); } catch (COMException) { }
                        var inline = sh.ConvertToInlineShape();
                        n++;
                        var tag = EnsurePictureTag(inline);
                        Log.Info("floating MathBlocks picture (" + wrap + ") put back in line: " + tag);
                    }
                    catch (COMException ex)
                    {
                        Log.Error("could not put a floating MathBlocks picture back in line", ex);
                    }
                }
            }
            finally
            {
                if (own) undo.EndCustomRecord();
            }
            return n;
        }

        private static bool IsInlineWrap(Word.Shape sh)
        {
            try
            {
                return sh.WrapFormat.Type == Word.WdWrapType.wdWrapInline;
            }
            catch (Exception)
            {
                return false;
            }
        }

        /// <summary>Pictures with MathBlocks alt text but no ID title (just inserted or pasted): their ID (title).</summary>
        internal int EnsureTitles(Word.Range range)
        {
            int n = 0;
            foreach (Word.InlineShape s in range.InlineShapes)
            {
                if (IsTag(TagOf(s)) || InsideMathBlocksControl(s.Range)) continue;
                if (!LooksLikeEquation(s)) continue;
                if (EnsurePictureTag(s) != null) n++;
            }
            return n;
        }

        /// <summary>The picture just inserted at a position (InsertXML), with its ID set as its title.</summary>
        internal Eq TitleInsertedPicture(Word.Document doc, int at, string tag)
        {
            var near = doc.Range(at, Math.Min(doc.Content.End, at + 400));
            Word.InlineShape candidate = null;
            foreach (Word.InlineShape s in near.InlineShapes)
            {
                var title = TagOf(s);
                if (title == tag) return new Eq(s);
                if (candidate == null && !IsTag(title) && LooksLikeEquation(s)) candidate = s;
            }
            if (candidate == null)
            {
                foreach (Word.InlineShape s in doc.InlineShapes)
                    if (TagOf(s) == tag) return new Eq(s);
                return null;
            }
            SetPictureTag(candidate, tag);
            return new Eq(candidate);
        }

        /// <summary>
        /// The equation a command is about: the selected picture, the picture right next to a caret,
        /// or the wrapper around the selection (native equations). Pictures without an ID title get
        /// theirs (from the hidden source, else a new one).
        /// </summary>
        internal Eq EquationAt(Word.Document doc, Word.Range r)
        {
            try
            {
                var wrapper = WrapperAt(doc, r);
                // A selected picture, or the picture just before/after the caret.
                var probes = new List<Word.Range> { r };
                if (r.Start == r.End)
                {
                    if (r.Start > 0) probes.Add(doc.Range(r.Start - 1, r.Start));
                    probes.Add(doc.Range(r.Start, Math.Min(r.Start + 1, doc.Content.End)));
                }
                foreach (var probe in probes)
                {
                    foreach (Word.InlineShape s in probe.InlineShapes)
                    {
                        if (InsideMathBlocksControl(s.Range)) continue;
                        if (!IsTag(TagOf(s)) && !LooksLikeEquation(s) && PictureSource(ShapeXml(s)) == null) continue;
                        var tag = EnsurePictureTag(s);
                        if (tag != null) return new Eq(s);
                    }
                }
                if (wrapper != null) return new Eq(wrapper);
            }
            catch (COMException)
            {
            }
            return null;
        }

        // ------------------------------------------------------------------ change watch (selection change)

        private readonly Dictionary<string, (int inline, int shapes, int controls)> _counts = new Dictionary<string, (int, int, int)>();

        /// <summary>
        /// Cheap watch on every selection change: only when the document's picture counts changed
        /// (a paste, a drop, a deletion) — floating MathBlocks pictures go back in line, and the
        /// equations near the selection are checked for a duplicated ID.
        /// </summary>
        internal void WatchChanges(Word.Selection sel)
        {
            var doc = sel.Document;
            string key;
            int ic, sc, cc;
            try
            {
                key = doc.FullName;
                ic = doc.InlineShapes.Count;
                sc = doc.Shapes.Count;
                cc = doc.ContentControls.Count;
            }
            catch (COMException)
            {
                return;
            }
            var had = _counts.TryGetValue(key, out var last);
            _counts[key] = (ic, sc, cc);
            if (!had || (last.inline == ic && last.shapes == sc && last.controls == cc)) return;
            Log.Info("document changed (paste, drop or delete?): pictures in line " + last.inline + "→" + ic + ", floating " + last.shapes + "→" + sc + ", content controls " + last.controls + "→" + cc);
            if (sc > 0 && sc != last.shapes) InlineFloatingNow(doc);
            if (ic > last.inline || cc > last.controls)
            {
                // Near the selection: the paragraph(s) around it.
                Word.Range near;
                try
                {
                    var p = sel.Range.Paragraphs;
                    near = doc.Range(Math.Max(0, p.First.Range.Start - 1), Math.Min(doc.Content.End, p.Last.Range.End + 1));
                    if (near.Start > 0) near = doc.Range(near.Start > 0 ? doc.Range(near.Start - 1, near.Start).Paragraphs[1].Range.Start : 0, near.End);
                }
                catch (COMException)
                {
                    return;
                }
                // Native equations: a pasted wrapper keeps its tag.
                foreach (Word.ContentControl w in near.ContentControls)
                {
                    var t = w.Tag;
                    if (IsTag(t) && FindByTag(doc, t).Count > 1) ResolveDuplicates(doc, t);
                }
                foreach (Word.InlineShape s in near.InlineShapes)
                {
                    var tag = TagOf(s);
                    try
                    {
                        // Paste diagnosis: what a pasted picture kept (title, alt text, hidden source, format).
                        var xml = ShapeXml(s);
                        Log.Info("  near the selection: picture title \"" + (tag ?? "") + "\", alt " + (LooksLikeEquation(s) ? "MathBlocks" : "other") + ", source " + (PictureSource(xml) != null ? (SourceTag(PictureSource(xml)) != null ? "with ID" : "without ID") : "none") + ", VML " + xml.Contains("<v:imagedata") + ", DrawingML " + xml.Contains("<pic:pic") + ", EMF " + xml.Contains("image/x-emf") + ", PNG " + xml.Contains("image/png") + ", in wrapper " + InsideMathBlocksControl(s.Range));
                    }
                    catch (COMException)
                    {
                    }
                    if (!IsTag(tag))
                    {
                        if (LooksLikeEquation(s) && !InsideMathBlocksControl(s.Range)) tag = EnsurePictureTag(s);
                        if (!IsTag(tag)) continue;
                    }
                    if (FindByTag(doc, tag).Count > 1) ResolveDuplicates(doc, tag);
                    RestoreLowering(s, "after a paste");
                }
            }
        }

        /// <summary>
        /// A pasted picture whose run lost its lowering (Merge Formatting drops character formatting):
        /// the lowering comes back from the depth in its hidden source. One undo step.
        /// </summary>
        internal void RestoreLowering(Word.InlineShape s, string why)
        {
            try
            {
                var depth = DepthOf(s); // picture's source, else the object's own data
                if (depth == null) return;
                var want = -(int)Math.Round(depth.Value);
                var r = s.Range;
                var cur = LoweringOf(s);
                if (cur != null && (int)Math.Round(cur.Value) == want) return;
                var undo = _app.UndoRecord;
                var own = !undo.IsRecordingCustomRecord;
                if (own) undo.StartCustomRecord("Restore equation baseline");
                try
                {
                    r.Font.Position = want;
                }
                finally
                {
                    if (own) undo.EndCustomRecord();
                }
                Log.Info("baseline of " + TagOf(s) + " restored to " + want + " pt (" + why + ")");
            }
            catch (Exception ex)
            {
                Log.Error("restoring an equation's baseline", ex);
            }
        }

        /// <summary>Records the document's current picture/control counts (the self-test, before a paste after an undo).</summary>
        internal void NoteCounts(Word.Document doc)
        {
            try
            {
                _counts[doc.FullName] = (doc.InlineShapes.Count, doc.Shapes.Count, doc.ContentControls.Count);
            }
            catch (Exception)
            {
            }
        }

        /// <summary>When a document opens: floating pictures back in line, duplicated IDs resolved, wrappers unlocked.</summary>
        internal void OnOpen(Word.Document doc)
        {
            InlineFloatingNow(doc);
            var renamed = ResolveDuplicates(doc);
            UnlockAll(doc);
            try
            {
                _counts[doc.FullName] = (doc.InlineShapes.Count, doc.Shapes.Count, doc.ContentControls.Count);
            }
            catch (COMException)
            {
            }
            if (renamed.Count > 0) Log.Info("on open: " + renamed.Count + " copied equation(s) got their own ID in " + doc.Name);
        }
    }
}
