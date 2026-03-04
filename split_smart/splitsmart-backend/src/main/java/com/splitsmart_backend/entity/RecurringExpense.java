package com.splitsmart.splitsmart_backend.entity;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity @Table(name="recurring_expenses")
@Data @Builder @NoArgsConstructor @AllArgsConstructor
public class RecurringExpense {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch=FetchType.LAZY)
    @JoinColumn(name="group_id",nullable=false)
    private Group group;

    @ManyToOne(fetch=FetchType.LAZY)
    @JoinColumn(name="paid_by_id",nullable=false)
    private User paidBy;

    @Column(nullable=false)
    private String description;

    @Column(nullable=false,precision=10,scale=2)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    private Expense.Category category = Expense.Category.GENERAL;

    @Enumerated(EnumType.STRING)
    @Builder.Default
    private Expense.SplitType splitType = Expense.SplitType.EQUAL;

    @Enumerated(EnumType.STRING)
    @Column(nullable=false)
    private Frequency frequency;

    private LocalDate nextDueDate;
    private LocalDate endDate;

    @Builder.Default
    private Boolean isActive = true;

    @Builder.Default
    @Column(updatable=false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public enum Frequency { DAILY, WEEKLY, MONTHLY, YEARLY }
}
