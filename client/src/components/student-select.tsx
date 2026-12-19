import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { SearchBar } from "@/components/ui/search-bar";
import { Badge } from "@/components/ui/badge";
import { UserX } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { GitHubBadge } from "@/components/github-badge";

interface Student {
  id: number;
  firstName: string;
  lastName: string;
  enrollmentNumber: string;
  course: string;
  department: string;
  mobile?: string | null;
  githubUsername?: string | null;
  githubProfileUrl?: string | null;
}

interface StudentSelectProps {
  selectedEnrollments: string[];
  onChange: (enrollments: string[]) => void;
  courseFilter?: string;
  maxSelections?: number;
}

export function StudentSelect({ selectedEnrollments, onChange, courseFilter, maxSelections }: StudentSelectProps) {
  const [search, setSearch] = useState("");

  const { data: students = [], isLoading } = useQuery<Student[]>({
    queryKey: ["/api/students"],
  });

  const filteredStudents = useMemo(() => {
    if (!search.trim()) return [];
    const query = search.toLowerCase();
    return students.filter(student => {
      // Apply course filter if specified
      if (courseFilter && student.course !== courseFilter) return false;
      
      // Exclude already selected
      if (selectedEnrollments.includes(student.enrollmentNumber)) return false;

      // Match name, enrollment, or mobile
      return (
        student.firstName.toLowerCase().includes(query) ||
        student.lastName.toLowerCase().includes(query) ||
        student.enrollmentNumber.toLowerCase().includes(query) ||
        (student.mobile && student.mobile.includes(query))
      );
    }).slice(0, 10); // Show max 10 suggestions
  }, [students, search, courseFilter, selectedEnrollments]);

  const addStudent = (enrollment: string) => {
    if (maxSelections && selectedEnrollments.length >= maxSelections) {
      return; // Reached limit
    }
    onChange([...selectedEnrollments, enrollment]);
    setSearch("");
  };

  const removeStudent = (enrollment: string) => {
    onChange(selectedEnrollments.filter(e => e !== enrollment));
  };

  return (
    <div className="space-y-4">
      <div className="relative">
        <SearchBar
          placeholder="Search student by name or enrollment number..."
          aria-label="Search student"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onClear={() => setSearch("")}
        />
        
        {search.trim() && (
          <div className="absolute z-10 w-full mt-1 bg-popover text-popover-foreground border rounded-2xl shadow-md">
            {isLoading ? (
              <div className="p-2 text-sm text-center text-muted-foreground">Loading...</div>
            ) : filteredStudents.length > 0 ? (
              <ScrollArea className="max-h-60">
                {filteredStudents.map(student => (
                  <div
                    key={student.id}
                    className="p-2 hover:bg-accent hover:text-accent-foreground cursor-pointer flex justify-between items-center"
                    onClick={() => addStudent(student.enrollmentNumber)}
                  >
                    <span>{student.firstName} {student.lastName}</span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge variant="outline">{student.enrollmentNumber}</Badge>
                      <GitHubBadge
                        compact
                        githubUsername={student.githubUsername}
                        githubProfileUrl={student.githubProfileUrl}
                      />
                      {student.mobile && (
                        <span className="text-xs text-muted-foreground font-mono">{student.mobile}</span>
                      )}
                    </div>
                  </div>
                ))}
              </ScrollArea>
            ) : (
              <div className="p-2 text-sm text-center text-muted-foreground">No matching students found.</div>
            )}
          </div>
        )}
      </div>

      {selectedEnrollments.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {selectedEnrollments.map((number) => {
              const student = students.find(s => s.enrollmentNumber === number);
              return (
                <Badge key={number} variant="secondary" className="flex items-center gap-1 p-1">
                  {student ? `${student.firstName} ${student.lastName} (${number})` : number}
                  <button type="button" onClick={() => removeStudent(number)} className="ml-1 hover:text-destructive">
                    <UserX className="h-3 w-3" />
                  </button>
                </Badge>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
