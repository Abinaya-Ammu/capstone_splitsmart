package com.splitsmart.splitsmart_backend.repository;
import com.splitsmart.splitsmart_backend.entity.RecurringExpense;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDate;
import java.util.List;
public interface RecurringExpenseRepository extends JpaRepository<RecurringExpense,Long> {
    List<RecurringExpense> findByGroupIdAndIsActiveTrue(Long groupId);
    List<RecurringExpense> findByPaidByIdAndIsActiveTrue(Long userId);
    @Query("SELECT r FROM RecurringExpense r WHERE r.isActive=true AND r.nextDueDate<=:today")
    List<RecurringExpense> findDueToday(LocalDate today);
}
